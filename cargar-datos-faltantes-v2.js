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

async function cargarDatosFaltantes() {
  const client = await pool.connect();
  
  try {
    await client.query("SET datestyle TO 'SQL, MDY';");
    console.log('✅ Formato de fecha configurado\n');

    const sqlFile = path.join(__dirname, 'instnwnd.sql');
    const content = fs.readFileSync(sqlFile, 'utf8');
    const lines = content.split('\n');
    
    function limpiarInsert(insert) {
      insert = insert.replace(/N'/g, "'");
      insert = insert.replace(/"dbo"\./g, '').replace(/\[dbo\]\./g, '');
      insert = insert.replace(/\s+/g, ' ').trim();
      return insert;
    }
    
    // CARGAR PRODUCTS
    console.log('📝 Cargando Products...');
    const productsInserts = [];
    let inProductInsert = false;
    let productInsert = '';
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith('INSERT "Products"') || line.startsWith('INSERT INTO "Products"')) {
        if (productInsert) productsInserts.push(productInsert);
        productInsert = line;
        inProductInsert = true;
      } else if (inProductInsert) {
        if (line.toUpperCase() === 'GO' || (line === '' && productInsert.includes(')'))) {
          if (productInsert) productsInserts.push(productInsert);
          productInsert = '';
          inProductInsert = false;
        } else if (line && !line.startsWith('--')) {
          productInsert += ' ' + line;
        }
      }
    }
    if (productInsert) productsInserts.push(productInsert);
    
    let productsInsertados = 0;
    let productsErrores = 0;
    
    for (const insert of productsInserts) {
      try {
        let insertLimpio = limpiarInsert(insert);
        
        // Remover ProductID (SERIAL)
        insertLimpio = insertLimpio.replace(/INSERT\s+(?:INTO\s+)?"Products"\("ProductID",/i, 'INSERT INTO "Products"(');
        
        // Convertir 0/1 a FALSE/TRUE para Discontinued (BOOLEAN)
        insertLimpio = insertLimpio.replace(/,\s*0\s*\)\s*$/i, ', FALSE)');
        insertLimpio = insertLimpio.replace(/,\s*1\s*\)\s*$/i, ', TRUE)');
        // También en medio de valores
        insertLimpio = insertLimpio.replace(/,\s*0\s*,/g, ', FALSE,');
        insertLimpio = insertLimpio.replace(/,\s*1\s*,/g, ', TRUE,');
        
        // Remover ProductID del VALUES
        insertLimpio = insertLimpio.replace(/VALUES\s*\(\s*(\d+)\s*,/i, 'VALUES(');
        
        if (!insertLimpio.match(/INSERT\s+INTO/i)) {
          insertLimpio = insertLimpio.replace(/INSERT\s+(["']?\w+)/i, 'INSERT INTO $1');
        }
        
        // Verificar que no tenga ProductID en la lista de columnas
        if (!insertLimpio.match(/"ProductID"/)) {
          await client.query(insertLimpio);
          productsInsertados++;
          if (productsInsertados % 10 === 0) {
            process.stdout.write(`\r   Progreso: ${productsInsertados}/${productsInserts.length}`);
          }
        }
      } catch (error) {
        productsErrores++;
        if (productsErrores <= 3) {
          console.log(`\r   ❌ Error: ${error.message.substring(0, 100)}`);
        }
      }
    }
    
    if (productsInsertados > 0) console.log(`\r   Progreso: ${productsInsertados}/${productsInserts.length}`);
    console.log(`   ✅ ${productsInsertados} insertados, ❌ ${productsErrores} errores\n`);
    
    // CARGAR ORDERS
    console.log('📝 Cargando Orders...');
    const ordersInserts = [];
    let inOrderInsert = false;
    let orderInsert = '';
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if ((line.startsWith('INSERT INTO "Orders"') || line.startsWith('INSERT "Orders"')) && line.includes('VALUES')) {
        if (orderInsert) ordersInserts.push(orderInsert);
        orderInsert = line;
        inOrderInsert = true;
      } else if (inOrderInsert) {
        if (line.toUpperCase() === 'GO' || (line === '' && orderInsert.includes(')'))) {
          if (orderInsert) ordersInserts.push(orderInsert);
          orderInsert = '';
          inOrderInsert = false;
        } else if (line && !line.startsWith('--')) {
          orderInsert += ' ' + line;
        }
      }
    }
    if (orderInsert) ordersInserts.push(orderInsert);
    
    let ordersInsertados = 0;
    let ordersErrores = 0;
    const erroresOrders = [];
    
    for (const insert of ordersInserts) {
      try {
        let insertLimpio = limpiarInsert(insert);
        
        // Remover OrderID (SERIAL) de la lista de columnas
        insertLimpio = insertLimpio.replace(/INSERT\s+(?:INTO\s+)?"Orders"\("OrderID",/i, 'INSERT INTO "Orders"(');
        
        // Remover OrderID del VALUES
        insertLimpio = insertLimpio.replace(/VALUES\s*\(\s*(\d+)\s*,/i, 'VALUES(');
        
        if (!insertLimpio.match(/INSERT\s+INTO/i)) {
          insertLimpio = insertLimpio.replace(/INSERT\s+(["']?\w+)/i, 'INSERT INTO $1');
        }
        
        // Verificar que no tenga OrderID
        if (!insertLimpio.match(/"OrderID"/)) {
          await client.query(insertLimpio);
          ordersInsertados++;
          if (ordersInsertados % 50 === 0) {
            process.stdout.write(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
          }
        }
      } catch (error) {
        ordersErrores++;
        if (ordersErrores <= 5) {
          erroresOrders.push(error.message.substring(0, 150));
        }
      }
    }
    
    if (ordersInsertados > 0) console.log(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
    console.log(`   ✅ ${ordersInsertados} insertados, ❌ ${ordersErrores} errores`);
    
    if (erroresOrders.length > 0) {
      console.log('\n   Primeros errores:');
      erroresOrders.forEach((err, i) => console.log(`   ${i + 1}. ${err}`));
    }
    
    // Resumen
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
    
    console.log('\n✅ ¡Carga completada!');
    
  } catch (error) {
    console.error('\n❌ Error fatal:', error.message);
  } finally {
    client.release();
    await pool.end();
  }
}

cargarDatosFaltantes().catch(console.error);

