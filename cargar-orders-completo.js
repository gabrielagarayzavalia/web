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

async function cargarOrders() {
  const client = await pool.connect();
  
  try {
    await client.query("SET datestyle TO 'SQL, MDY';");
    console.log('✅ Formato de fecha configurado\n');

    const sqlFile = path.join(__dirname, 'instnwnd.sql');
    const content = fs.readFileSync(sqlFile, 'utf8');
    
    console.log('📝 Extrayendo INSERTs de Orders...');
    
    // Buscar INSERTs usando regex que capture multilínea
    const ordersRegex = /INSERT\s+(?:INTO\s+)?"Orders"[\s\S]*?VALUES[\s\S]*?\)(?=\s*(?:INSERT|GO|$))/gi;
    let matches = [];
    let match;
    
    // Reset regex
    ordersRegex.lastIndex = 0;
    while ((match = ordersRegex.exec(content)) !== null) {
      matches.push(match[0]);
    }
    
    console.log(`   📊 ${matches.length} INSERTs encontrados\n`);
    
    if (matches.length === 0) {
      console.log('⚠️  No se encontraron INSERTs');
      return;
    }
    
    console.log('📝 Cargando Orders...\n');
    
    let ordersInsertados = 0;
    let ordersErrores = 0;
    const errores = [];
    
    for (const insert of matches) {
      try {
        // Limpiar el INSERT
        let insertLimpio = insert
          .replace(/N'/g, "'")  // Unicode strings
          .replace(/"dbo"\./g, '')
          .replace(/\[dbo\]\./g, '')
          .replace(/\s+/g, ' ')  // Espacios múltiples a uno
          .trim();
        
        // Remover OrderID de la lista de columnas
        insertLimpio = insertLimpio.replace(/INSERT\s+(?:INTO\s+)?"Orders"\("OrderID",/i, 'INSERT INTO "Orders"(');
        
        // Remover OrderID del VALUES (primer número)
        insertLimpio = insertLimpio.replace(/VALUES\s*\(\s*(\d+)\s*,/i, 'VALUES(');
        
        // Asegurar INSERT INTO
        if (!insertLimpio.match(/INSERT\s+INTO/i)) {
          insertLimpio = insertLimpio.replace(/INSERT\s+(["']?\w+)/i, 'INSERT INTO $1');
        }
        
        // Verificar que no tenga OrderID en las columnas
        if (!insertLimpio.match(/"OrderID"/)) {
          await client.query(insertLimpio);
          ordersInsertados++;
          
          if (ordersInsertados % 50 === 0) {
            process.stdout.write(`\r   Progreso: ${ordersInsertados}/${matches.length}`);
          }
        }
      } catch (error) {
        ordersErrores++;
        if (ordersErrores <= 5 && !error.message.includes('duplicate key')) {
          errores.push(error.message.substring(0, 150));
        }
      }
    }
    
    if (ordersInsertados > 0) {
      console.log(`\r   Progreso: ${ordersInsertados}/${matches.length}`);
    }
    console.log(`\n   ✅ ${ordersInsertados} insertados, ❌ ${ordersErrores} errores`);
    
    if (errores.length > 0) {
      console.log('\n   Primeros errores:');
      errores.forEach((err, i) => console.log(`   ${i + 1}. ${err}`));
    }
    
    // Resumen final
    console.log('\n' + '='.repeat(60));
    console.log('📊 RESUMEN FINAL');
    console.log('='.repeat(60));
    
    const tablas = ['Categories', 'Employees', 'Products', 'Orders'];
    for (const tabla of tablas) {
      try {
        const result = await client.query(`SELECT COUNT(*) as count FROM "${tabla}";`);
        console.log(`   ${tabla.padEnd(15)}: ${result.rows[0].count} registros`);
      } catch (error) {
        console.log(`   ${tabla.padEnd(15)}: Error`);
      }
    }
    
    console.log('\n✅ ¡Carga de Orders completada!');
    
  } catch (error) {
    console.error('\n❌ Error fatal:', error.message);
    console.error(error.stack);
  } finally {
    client.release();
    await pool.end();
  }
}

cargarOrders().catch(console.error);

