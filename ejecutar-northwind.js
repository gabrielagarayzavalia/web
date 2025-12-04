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

async function ejecutarScript() {
  const scriptPath = path.join(__dirname, 'instnwnd_postgresql.sql');
  
  if (!fs.existsSync(scriptPath)) {
    console.error('❌ Error: No se encuentra el archivo instnwnd_postgresql.sql');
    console.log('💡 Ejecuta primero: node convert-to-postgresql.js');
    process.exit(1);
  }

  console.log('📖 Leyendo archivo SQL...');
  let sql = fs.readFileSync(scriptPath, 'utf8');

  // Dividir en sentencias individuales (separadas por ;)
  // Pero mantener BEGIN y COMMIT juntos
  const statements = sql
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.match(/^--/));

  console.log(`📊 Encontradas ${statements.length} sentencias SQL`);
  console.log('🚀 Iniciando ejecución...\n');

  const client = await pool.connect();
  let ejecutadas = 0;
  let errores = 0;
  const erroresDetallados = [];

  try {
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      
      // Saltar sentencias vacías o solo comentarios
      if (!statement || statement.length < 10) continue;

      try {
        await client.query(statement);
        ejecutadas++;
        
        if (ejecutadas % 100 === 0) {
          process.stdout.write(`\r✅ Ejecutadas: ${ejecutadas} | ❌ Errores: ${errores}`);
        }
      } catch (error) {
        errores++;
        erroresDetallados.push({
          linea: i + 1,
          error: error.message,
          sql: statement.substring(0, 200) + '...'
        });

        // Mostrar los primeros 10 errores
        if (errores <= 10) {
          console.log(`\n❌ Error en sentencia ${i + 1}:`);
          console.log(`   ${error.message}`);
        }
      }
    }

    console.log(`\n\n📊 Resumen:`);
    console.log(`   ✅ Ejecutadas correctamente: ${ejecutadas}`);
    console.log(`   ❌ Errores: ${errores}`);

    if (errores > 0) {
      console.log(`\n⚠️  Se encontraron ${errores} errores.`);
      console.log(`   Los primeros 10 errores se mostraron arriba.`);
      console.log(`\n💡 Consejos:`);
      console.log(`   1. Revisa los errores específicos`);
      console.log(`   2. Puede que necesites ajustar manualmente el script`);
      console.log(`   3. Algunos errores pueden ser de vistas o procedimientos que puedes omitir`);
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

ejecutarScript().catch(console.error);

