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
    
    // Buscar todos los INSERTs de Orders usando regex global
    const ordersRegex = /INSERT\s+(?:INTO\s+)?"Orders"[\s\S]*?VALUES[\s\S]*?\)(?=\s*INSERT|\s*GO|$)/gi;
    const matches = content.match(ordersRegex);
    
    console.log(`   📊 ${matches ? matches.length : 0} INSERTs encontrados con regex\n`);
    
    if (!matches || matches.length === 0) {
      // Método alternativo: buscar línea por línea
      console.log('   🔄 Intentando método alternativo...\n');
      const lines = content.split('\n');
      const inserts = [];
      let currentInsert = '';
      let collecting = false;
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        if (line.trim().match(/^INSERT\s+(?:INTO\s+)?"Orders"/i)) {
          if (currentInsert && currentInsert.includes('VALUES')) {
            inserts.push(currentInsert.trim());
          }
          currentInsert = line;
          collecting = true;
        } else if (collecting) {
          currentInsert += ' ' + line.trim();
          
          if (line.trim().toUpperCase() === 'GO' || (line.trim() === '' && currentInsert.includes(')') && !currentInsert.match(/VALUES[\s\S]*\)\s*\)/))) {
            if (currentInsert.includes('VALUES')) {
              inserts.push(currentInsert.trim());
            }
            currentInsert = '';
            collecting = false;
          }
        }
      }
      
      if (currentInsert && currentInsert.includes('VALUES')) {
        inserts.push(currentInsert.trim());
      }
      
      console.log(`   📊 ${inserts.length} INSERTs encontrados (método alternativo)\n`);
      
      if (inserts.length === 0) {
        console.log('⚠️  No se encontraron INSERTs. Verificando estructura del archivo...');
        
        // Contar cuántas veces aparece "Orders" en el archivo
        const ordersCount = (content.match(/Orders/gi) || []).length;
        console.log(`   El término "Orders" aparece ${ordersCount} veces en el archivo.`);
        
        return;
      }
      
      console.log('📝 Cargando Orders...\n');
      
      let ordersInsertados = 0;
      let ordersErrores = 0;
      
      for (const insert of inserts) {
        try {
          let insertLimpio = insert
            .replace(/N'/g, "'")
            .replace(/"dbo"\./g, '')
            .replace(/\s+/g, ' ')
            .trim();
          
          // Remover OrderID
          insertLimpio = insertLimpio.replace(/INSERT\s+(?:INTO\s+)?"Orders"\("OrderID",/i, 'INSERT INTO "Orders"(');
          
          // Remover primer valor numérico del VALUES
          insertLimpio = insertLimpio.replace(/VALUES\s*\(\s*(\d+)\s*,/i, 'VALUES(');
          
          if (!insertLimpio.match(/INSERT\s+INTO/i)) {
            insertLimpio = insertLimpio.replace(/INSERT\s+(["']?\w+)/i, 'INSERT INTO $1');
          }
          
          if (!insertLimpio.match(/"OrderID"/)) {
            await client.query(insertLimpio);
            ordersInsertados++;
            if (ordersInsertados % 50 === 0) {
              process.stdout.write(`\r   Progreso: ${ordersInsertados}/${inserts.length}`);
            }
          }
        } catch (error) {
          ordersErrores++;
          if (ordersErrores <= 3) {
            console.log(`\r   ❌ Error: ${error.message.substring(0, 100)}`);
          }
        }
      }
      
      if (ordersInsertados > 0) console.log(`\r   Progreso: ${ordersInsertados}/${inserts.length}`);
      console.log(`\n   ✅ ${ordersInsertados} insertados, ❌ ${ordersErrores} errores\n`);
      
      // Resumen
      console.log('='.repeat(60));
      console.log('📊 RESUMEN');
      console.log('='.repeat(60));
      
      const result = await client.query(`SELECT COUNT(*) as count FROM "Orders";`);
      console.log(`   Orders: ${result.rows[0].count} registros\n`);
      
    } else {
      console.log(`✅ Se encontraron ${matches.length} INSERTs con regex\n`);
      console.log('⚠️  Necesito implementar el procesamiento de estos INSERTs.');
    }
    
  } catch (error) {
    console.error('\n❌ Error fatal:', error.message);
  } finally {
    client.release();
    await pool.end();
  }
}

cargarOrders().catch(console.error);

