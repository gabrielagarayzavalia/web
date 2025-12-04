const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432'),
  database: process.env.POSTGRES_DB || 'northwind',
  user: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD || 'postgres',
});

console.log('📖 Leyendo archivo SQL original...');

const sqlFile = path.join(__dirname, 'instnwnd.sql');
let content = fs.readFileSync(sqlFile, 'utf8');

async function cargarDatos() {
  const client = await pool.connect();
  
  try {
    // Configurar formato de fecha para PostgreSQL
    await client.query("SET datestyle TO 'SQL, MDY';");
    console.log('✅ Formato de fecha configurado\n');

    // Dividir el contenido por GO (separador de batch de SQL Server)
    const batches = content.split(/\s*GO\s*/i);
    
    // Filtrar solo los INSERTs
    const inserts = batches
      .map(batch => batch.trim())
      .filter(batch => batch.toUpperCase().startsWith('INSERT'))
      .map(insert => {
        // Limpiar el INSERT
        // Convertir N'string' a 'string' (Unicode de SQL Server)
        insert = insert.replace(/N'/g, "'");
        
        // Agregar INTO después de INSERT si no está
        insert = insert.replace(/INSERT\s+(["']?\w+["']?)/i, 'INSERT INTO $1');
        
        // Eliminar schema dbo
        insert = insert.replace(/"dbo"\./g, '');
        insert = insert.replace(/\[dbo\]\./g, '');
        
        // Asegurar punto y coma al final
        if (!insert.trim().endsWith(';')) {
          insert = insert.trim() + ';';
        }
        
        return insert;
      });
    
    console.log(`📊 Encontrados ${inserts.length} INSERTs\n`);
    
    if (inserts.length === 0) {
      console.log('⚠️  No se encontraron INSERTs. Verificando formato del archivo...');
      // Intentar otra estrategia: buscar INSERTs línea por línea
      const lines = content.split('\n');
      let inInsert = false;
      let currentInsert = '';
      const inserts2 = [];
      
      for (const line of lines) {
        const trimmed = line.trim();
        
        if (trimmed.toUpperCase().startsWith('INSERT')) {
          if (currentInsert) {
            inserts2.push(currentInsert);
          }
          currentInsert = trimmed;
          inInsert = true;
        } else if (inInsert) {
          if (trimmed.toUpperCase() === 'GO' || trimmed === '') {
            if (currentInsert) {
              inserts2.push(currentInsert);
              currentInsert = '';
            }
            inInsert = false;
          } else if (!trimmed.startsWith('--')) {
            currentInsert += ' ' + trimmed;
          }
        }
      }
      
      if (currentInsert) {
        inserts2.push(currentInsert);
      }
      
      if (inserts2.length > 0) {
        console.log(`✅ Encontrados ${inserts2.length} INSERTs (método alternativo)\n`);
        inserts.push(...inserts2.map(insert => {
          insert = insert.replace(/N'/g, "'");
          insert = insert.replace(/INSERT\s+(["']?\w+["']?)/i, 'INSERT INTO $1');
          insert = insert.replace(/"dbo"\./g, '');
          return insert.trim().endsWith(';') ? insert.trim() : insert.trim() + ';';
        }));
      }
    }
    
    if (inserts.length === 0) {
      console.error('❌ No se encontraron INSERTs para ejecutar.');
      return;
    }
    
    // Agrupar INSERTs por tabla para mejor manejo
    const porTabla = {};
    inserts.forEach(insert => {
      // Detectar nombre de tabla
      const match = insert.match(/INSERT\s+(?:INTO\s+)?["']?(\w+)/i);
      if (match) {
        const tabla = match[1];
        if (!porTabla[tabla]) porTabla[tabla] = [];
        porTabla[tabla].push(insert);
      }
    });
    
    console.log('📋 INSERTs agrupados por tabla:');
    Object.keys(porTabla).sort().forEach(tabla => {
      console.log(`   - ${tabla}: ${porTabla[tabla].length} registros`);
    });
    console.log();
    
    // Orden de ejecución (importante para foreign keys)
    const ordenEjecucion = [
      'Categories',
      'Customers',
      'Employees',
      'Shippers',
      'Suppliers',
      'Region',
      'Territories',
      'Products',
      'Orders',
      'Order',  // Para "Order Details"
      'CustomerDemographics',
      'CustomerCustomerDemo',
      'EmployeeTerritories'
    ];
    
    let totalInsertados = 0;
    let totalErrores = 0;
    const errores = [];
    
    // Ejecutar INSERTs por tabla
    for (const tabla of ordenEjecucion) {
      // Buscar también variaciones del nombre
      const tablasEncontradas = Object.keys(porTabla).filter(t => 
        t.toLowerCase() === tabla.toLowerCase() || 
        t.toLowerCase().startsWith(tabla.toLowerCase())
      );
      
      for (const tablaReal of tablasEncontradas) {
        if (porTabla[tablaReal] && porTabla[tablaReal].length > 0) {
          console.log(`📝 Insertando en "${tablaReal}"...`);
          let insertados = 0;
          let erroresTabla = 0;
          
          for (const insert of porTabla[tablaReal]) {
            try {
              await client.query(insert);
              insertados++;
              totalInsertados++;
              
              // Mostrar progreso cada 50 registros
              if (insertados % 50 === 0) {
                process.stdout.write(`\r   Progreso: ${insertados}/${porTabla[tablaReal].length}`);
              }
            } catch (error) {
              erroresTabla++;
              totalErrores++;
              
              // Guardar solo los primeros errores
              if (erroresTabla <= 3) {
                errores.push({
                  tabla: tablaReal,
                  error: error.message,
                  sql: insert.substring(0, 200)
                });
              }
            }
          }
          
          if (insertados > 0 && insertados % 50 !== 0) {
            console.log(`\r   Progreso: ${insertados}/${porTabla[tablaReal].length}`);
          }
          
          if (erroresTabla === 0) {
            console.log(`   ✅ ${insertados} registros insertados exitosamente\n`);
          } else {
            console.log(`   ✅ ${insertados} insertados, ❌ ${erroresTabla} errores\n`);
          }
        }
      }
    }
    
    // Ejecutar tablas que no estén en el orden de ejecución
    const tablasRestantes = Object.keys(porTabla).filter(t => 
      !ordenEjecucion.some(oe => t.toLowerCase().startsWith(oe.toLowerCase()))
    );
    
    for (const tabla of tablasRestantes) {
      console.log(`📝 Insertando en "${tabla}"...`);
      let insertados = 0;
      let erroresTabla = 0;
      
      for (const insert of porTabla[tabla]) {
        try {
          await client.query(insert);
          insertados++;
          totalInsertados++;
        } catch (error) {
          erroresTabla++;
          totalErrores++;
          
          if (erroresTabla <= 3) {
            errores.push({
              tabla,
              error: error.message,
              sql: insert.substring(0, 200)
            });
          }
        }
      }
      
      if (erroresTabla === 0) {
        console.log(`   ✅ ${insertados} registros insertados\n`);
      } else {
        console.log(`   ✅ ${insertados} insertados, ❌ ${erroresTabla} errores\n`);
      }
    }
    
    // Mostrar resumen
    console.log('\n' + '='.repeat(60));
    console.log('📊 RESUMEN FINAL');
    console.log('='.repeat(60));
    console.log(`✅ Total de registros insertados: ${totalInsertados}`);
    console.log(`❌ Total de errores: ${totalErrores}`);
    
    if (errores.length > 0) {
      console.log('\n⚠️  Primeros errores encontrados:');
      errores.slice(0, 10).forEach((err, i) => {
        console.log(`\n${i + 1}. Tabla: ${err.tabla}`);
        console.log(`   Error: ${err.error}`);
        console.log(`   SQL: ${err.sql}...`);
      });
    }
    
    // Verificar conteos por tabla
    console.log('\n📊 Verificando registros cargados en cada tabla:\n');
    const tablasParaVerificar = [
      'Categories', 'Customers', 'Employees', 'Products', 
      'Orders', 'Shippers', 'Suppliers', 'Order Details'
    ];
    
    for (const tabla of tablasParaVerificar) {
      try {
        const result = await client.query(`SELECT COUNT(*) as count FROM "${tabla}";`);
        console.log(`   ${tabla.padEnd(20)}: ${result.rows[0].count} registros`);
      } catch (error) {
        console.log(`   ${tabla.padEnd(20)}: Error al contar (${error.message})`);
      }
    }
    
    console.log('\n✅ ¡Carga de datos completada!');
    
  } catch (error) {
    console.error('\n❌ Error fatal:', error.message);
    if (error.stack) {
      console.error('\nStack trace:', error.stack);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

cargarDatos().catch(console.error);
