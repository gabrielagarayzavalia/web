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

async function cargarProductosYOrders() {
  const client = await pool.connect();
  
  try {
    await client.query("SET datestyle TO 'SQL, MDY';");
    console.log('✅ Formato de fecha configurado\n');

    const sqlFile = path.join(__dirname, 'instnwnd.sql');
    const content = fs.readFileSync(sqlFile, 'utf8');
    
    // CARGAR PRODUCTS - Parsear manualmente
    console.log('📝 Cargando Products...');
    
    // Leer línea por línea para Products
    const productsLines = [];
    const allLines = content.split('\n');
    let inProducts = false;
    let currentProductLine = '';
    
    for (const line of allLines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('INSERT "Products"')) {
        if (currentProductLine) productsLines.push(currentProductLine);
        currentProductLine = trimmed;
        inProducts = true;
      } else if (inProducts) {
        if (trimmed.toUpperCase() === 'GO' || trimmed === '') {
          if (currentProductLine) productsLines.push(currentProductLine);
          currentProductLine = '';
          inProducts = false;
        } else {
          currentProductLine += ' ' + trimmed;
        }
      }
    }
    if (currentProductLine) productsLines.push(currentProductLine);
    
    let productsInsertados = 0;
    let productsErrores = 0;
    
    for (const line of productsLines) {
      try {
        // Extraer valores usando regex
        const match = line.match(/VALUES\s*\(\s*(\d+)\s*,\s*'([^']*(?:''[^']*)*)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'([^']*(?:''[^']*)*)'\s*,\s*([\d.]+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i);
        
        if (match) {
          const [, productId, productName, supplierId, categoryId, quantityPerUnit, unitPrice, unitsInStock, unitsOnOrder, reorderLevel, discontinued] = match;
          
          // Convertir 0/1 a FALSE/TRUE solo para Discontinued
          const discontinuedBool = discontinued === '0' ? 'FALSE' : 'TRUE';
          
          // Construir INSERT sin ProductID (SERIAL)
          const sql = `INSERT INTO "Products" ("ProductName", "SupplierID", "CategoryID", "QuantityPerUnit", "UnitPrice", "UnitsInStock", "UnitsOnOrder", "ReorderLevel", "Discontinued") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`;
          
          await client.query(sql, [
            productName.replace(/''/g, "'"),
            parseInt(supplierId),
            parseInt(categoryId),
            quantityPerUnit.replace(/''/g, "'"),
            parseFloat(unitPrice),
            parseInt(unitsInStock),
            parseInt(unitsOnOrder),
            parseInt(reorderLevel),
            discontinued === '0'
          ]);
          
          productsInsertados++;
          if (productsInsertados % 10 === 0) {
            process.stdout.write(`\r   Progreso: ${productsInsertados}/${productsLines.length}`);
          }
        }
      } catch (error) {
        productsErrores++;
        if (productsErrores <= 5) {
          console.log(`\r   ❌ Error en línea: ${error.message.substring(0, 80)}`);
        }
      }
    }
    
    if (productsInsertados > 0) console.log(`\r   Progreso: ${productsInsertados}/${productsLines.length}`);
    console.log(`   ✅ ${productsInsertados} insertados, ❌ ${productsErrores} errores\n`);
    
    // CARGAR ORDERS
    console.log('📝 Cargando Orders...');
    
    const ordersLines = [];
    inProducts = false;
    let currentOrderLine = '';
    
    for (const line of allLines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('INSERT INTO "Orders"') || (trimmed.startsWith('INSERT "Orders"') && trimmed.includes('VALUES'))) {
        if (currentOrderLine) ordersLines.push(currentOrderLine);
        currentOrderLine = trimmed;
        inProducts = true;
      } else if (inProducts) {
        if (trimmed.toUpperCase() === 'GO') {
          if (currentOrderLine) ordersLines.push(currentOrderLine);
          currentOrderLine = '';
          inProducts = false;
        } else if (trimmed && !trimmed.startsWith('--')) {
          currentOrderLine += ' ' + trimmed;
        }
      }
    }
    if (currentOrderLine) ordersLines.push(currentOrderLine);
    
    console.log(`   📊 Encontradas ${ordersLines.length} líneas de Orders`);
    
    // Extraer INSERTs completos
    const ordersInserts = [];
    let currentInsert = '';
    
    for (const line of allLines) {
      const trimmed = line.trim();
      if (trimmed.match(/^INSERT\s+(?:INTO\s+)?"Orders"/i)) {
        if (currentInsert) ordersInserts.push(currentInsert.trim());
        currentInsert = trimmed;
      } else if (currentInsert) {
        if (trimmed.toUpperCase() === 'GO' || (trimmed === '' && currentInsert.includes(')'))) {
          if (currentInsert) ordersInserts.push(currentInsert.trim());
          currentInsert = '';
        } else if (trimmed && !trimmed.startsWith('--')) {
          currentInsert += ' ' + trimmed;
        }
      }
    }
    if (currentInsert) ordersInserts.push(currentInsert.trim());
    
    console.log(`   📊 ${ordersInserts.length} INSERTs completos de Orders encontrados\n`);
    
    let ordersInsertados = 0;
    let ordersErrores = 0;
    
    for (const insert of ordersInserts) {
      try {
        let insertLimpio = insert
          .replace(/N'/g, "'")
          .replace(/"dbo"\./g, '')
          .replace(/\s+/g, ' ')
          .trim();
        
        // Remover OrderID
        insertLimpio = insertLimpio.replace(/INSERT\s+(?:INTO\s+)?"Orders"\("OrderID",/i, 'INSERT INTO "Orders"(');
        
        // Remover primer valor numérico (OrderID) del VALUES
        insertLimpio = insertLimpio.replace(/VALUES\s*\(\s*\d+\s*,/i, 'VALUES(');
        
        if (!insertLimpio.match(/INSERT\s+INTO/i)) {
          insertLimpio = insertLimpio.replace(/INSERT\s+(["']?\w+)/i, 'INSERT INTO $1');
        }
        
        // Verificar que no tenga OrderID en columnas
        if (!insertLimpio.match(/"OrderID"/)) {
          await client.query(insertLimpio);
          ordersInsertados++;
          if (ordersInsertados % 50 === 0) {
            process.stdout.write(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
          }
        }
      } catch (error) {
        ordersErrores++;
        if (ordersErrores <= 5 && !error.message.includes('duplicate key')) {
          console.log(`\r   ❌ Error: ${error.message.substring(0, 100)}`);
        }
      }
    }
    
    if (ordersInsertados > 0) console.log(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
    console.log(`   ✅ ${ordersInsertados} insertados, ❌ ${ordersErrores} errores\n`);
    
    // Resumen
    console.log('='.repeat(60));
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
    console.error(error.stack);
  } finally {
    client.release();
    await pool.end();
  }
}

cargarProductosYOrders().catch(console.error);

