const fs = require('fs');
const { Pool } = require('pg');
const path = require('path');

// Configuración de la base de datos
const pool = new Pool({
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432'),
  database: process.env.POSTGRES_DB || 'northwind',
  user: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD || 'postgres',
});

// Función para limpiar y corregir SQL
function limpiarSQL(sql) {
  // Eliminar verificaciones de sysobjects completamente
  sql = sql.replace(/if\s+exists\s*\(select\s+\*\s+from\s+sysobjects[^;]*;/gi, '');
  
  // Eliminar comandos SET específicos de SQL Server
  sql = sql.replace(/SET\s+(NOCOUNT|DATEFORMAT|quoted_identifier)[^;]*;?/gi, '');
  
  // Eliminar líneas corruptas
  sql = sql.split('\n')
    .filter(line => {
      const trimmed = line.trim();
      // Eliminar líneas que son solo restos
      if (trimmed.match(/^[a-z]{1,3}"?;?\s*$/i) && trimmed.length < 10 && !trimmed.match(/^(CREATE|INSERT|SELECT|UPDATE|DELETE|DROP|ALTER|BEGIN|COMMIT|END)/i)) {
        return false;
      }
      // Eliminar líneas que contienen nombres corruptos en medio
      if (trimmed.includes('Cate;') || trimmed.includes('ry";')) {
        return false;
      }
      return true;
    })
    .join('\n');
  
  // Corregir tipos de datos
  sql = sql.replace(/"int"\s+SERIAL/gi, 'SERIAL');
  sql = sql.replace(/"TIMESTAMP"/gi, 'TIMESTAMP');
  sql = sql.replace(/"BYTEA"/gi, 'BYTEA');
  sql = sql.replace(/"TEXT"/gi, 'TEXT');
  sql = sql.replace(/"int"/gi, 'INTEGER');
  sql = sql.replace(/"money"/gi, 'NUMERIC(19,4)');
  sql = sql.replace(/"bit"/gi, 'BOOLEAN');
  sql = sql.replace(/"smallint"/gi, 'SMALLINT');
  sql = sql.replace(/"real"/gi, 'REAL');
  
  // Eliminar CLUSTERED
  sql = sql.replace(/\bPRIMARY KEY\s+CLUSTERED/gi, 'PRIMARY KEY');
  
  // Eliminar dbo schema
  sql = sql.replace(/"dbo"\./gi, '');
  sql = sql.replace(/\[dbo\]\./gi, '');
  
  // Convertir funciones
  sql = sql.replace(/\bgetdate\(\)/gi, 'CURRENT_TIMESTAMP');
  
  return sql;
}

async function ejecutarYCorregir() {
  const scriptPath = path.join(__dirname, 'instnwnd_postgresql_fixed.sql');
  
  if (!fs.existsSync(scriptPath)) {
    console.error('❌ Error: No se encuentra el archivo instnwnd_postgresql_fixed.sql');
    console.log('💡 Ejecuta primero: node convert-to-postgresql-v2.js');
    process.exit(1);
  }

  console.log('📖 Leyendo archivo SQL...');
  let sql = fs.readFileSync(scriptPath, 'utf8');

  console.log('🧹 Limpiando SQL...');
  sql = limpiarSQL(sql);

  // Dividir en sentencias individuales
  const statements = sql
    .split(/[;]\s*(?=[A-Z])/i)
    .map(s => s.trim())
    .filter(s => {
      s = s.trim();
      // Omitir comentarios, líneas vacías, BEGIN, COMMIT
      if (!s || s.length < 5) return false;
      if (s.match(/^--/)) return false;
      if (s.match(/^\/\*/)) return false;
      if (s.match(/^\s*(BEGIN|COMMIT|SET\s+datestyle)/i)) return false;
      // Omitir verificaciones de sysobjects que quedaron
      if (s.match(/if\s+exists.*sysobjects/i)) return false;
      // Omitir procedimientos almacenados por ahora
      if (s.match(/CREATE\s+(PROCEDURE|PROC)\s+/i)) return false;
      return true;
    });

  console.log(`📊 Encontradas ${statements.length} sentencias SQL válidas`);
  console.log('🚀 Iniciando ejecución...\n');

  const client = await pool.connect();
  let ejecutadas = 0;
  let errores = 0;
  const erroresDetallados = [];

  try {
    // Primero, eliminar tablas existentes si las hay (opcional)
    console.log('🗑️  Eliminando tablas existentes (si existen)...');
    const tablas = ['Employees', 'Categories', 'Customers', 'Shippers', 'Suppliers', 
                   'Orders', 'Products', '"Order Details"', 'CustomerCustomerDemo',
                   'CustomerDemographics', 'Region', 'Territories', 'EmployeeTerritories'];
    
    for (const tabla of tablas) {
      try {
        await client.query(`DROP TABLE IF EXISTS "${tabla}" CASCADE;`);
      } catch (e) {
        // Ignorar errores de tablas que no existen
      }
    }

    console.log('\n📝 Creando tablas y cargando datos...\n');

    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      
      if (!statement || statement.length < 10) continue;

      try {
        await client.query(statement);
        ejecutadas++;
        
        if (ejecutadas % 50 === 0) {
          process.stdout.write(`\r✅ Ejecutadas: ${ejecutadas} | ❌ Errores: ${errores}`);
        }
      } catch (error) {
        errores++;
        erroresDetallados.push({
          numero: i + 1,
          error: error.message,
          sql: statement.substring(0, 150) + '...'
        });

        // Mostrar los primeros 5 errores con más detalle
        if (errores <= 5) {
          console.log(`\n❌ Error en sentencia ${i + 1}:`);
          console.log(`   ${error.message}`);
          if (error.position) {
            console.log(`   Posición: ${error.position}`);
          }
        }
      }
    }

    console.log(`\n\n📊 Resumen Final:`);
    console.log(`   ✅ Ejecutadas correctamente: ${ejecutadas}`);
    console.log(`   ❌ Errores: ${errores}`);

    if (errores > 0) {
      console.log(`\n⚠️  Se encontraron ${errores} errores.`);
      console.log(`\n💡 Los primeros 5 errores se mostraron arriba.`);
      console.log(`\n📋 Verificando tablas creadas...`);
      
      // Verificar qué tablas se crearon
      const result = await client.query(`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        ORDER BY table_name;
      `);
      
      console.log(`\n✅ Tablas creadas: ${result.rows.length}`);
      result.rows.forEach(row => {
        console.log(`   - ${row.table_name}`);
      });
    } else {
      console.log('\n✅ ¡Script ejecutado exitosamente!');
    }

  } catch (error) {
    console.error('\n❌ Error fatal:', error.message);
  } finally {
    client.release();
    await pool.end();
  }
}

ejecutarYCorregir().catch(console.error);

