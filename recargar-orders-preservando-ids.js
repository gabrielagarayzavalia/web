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

async function recargarOrders() {
  const client = await pool.connect();
  
  try {
    await client.query("SET datestyle TO 'SQL, MDY';");
    console.log('✅ Formato de fecha configurado\n');

    // Eliminar Orders existentes y resetear secuencia
    console.log('🗑️  Eliminando Orders existentes...');
    await client.query('DELETE FROM "Orders";');
    await client.query('ALTER SEQUENCE "Orders_OrderID_seq" RESTART WITH 1;');
    console.log('✅ Orders eliminados\n');

    const sqlFile = path.join(__dirname, 'instnwnd.sql');
    console.log('📖 Leyendo archivo SQL...');
    const content = fs.readFileSync(sqlFile, 'utf8');
    const lines = content.split('\n');
    
    console.log('📝 Extrayendo INSERTs de Orders...\n');
    
    // Extraer INSERTs
    const ordersInserts = [];
    let currentInsert = null;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      
      if (trimmed.match(/^INSERT\s+(?:INTO\s+)?"Orders"/i)) {
        if (currentInsert) ordersInserts.push(currentInsert);
        currentInsert = {
          lines: [line]
        };
      } else if (currentInsert) {
        currentInsert.lines.push(line);
        
        if (trimmed.match(/^INSERT\s+(?:INTO\s+)?"Orders"/i) || trimmed.toUpperCase() === 'GO') {
          if (trimmed.match(/^INSERT\s+(?:INTO\s+)?"Orders"/i)) {
            ordersInserts.push(currentInsert);
            currentInsert = {
              lines: [line]
            };
          } else {
            ordersInserts.push(currentInsert);
            currentInsert = null;
          }
        }
      }
    }
    
    if (currentInsert) {
      ordersInserts.push(currentInsert);
    }
    
    console.log(`   📊 ${ordersInserts.length} INSERTs encontrados\n`);
    console.log('📝 Cargando Orders preservando OrderID originales...\n');
    
    let ordersInsertados = 0;
    let ordersErrores = 0;
    
    for (let idx = 0; idx < ordersInserts.length; idx++) {
      const insertObj = ordersInserts[idx];
      
      try {
        const fullText = insertObj.lines.join(' ');
        
        // Extraer OrderID original
        const orderIdMatch = fullText.match(/VALUES\s*\((\d+),/);
        if (!orderIdMatch) {
          ordersErrores++;
          continue;
        }
        
        const originalOrderId = parseInt(orderIdMatch[1]);
        
        // Extraer valores (sin OrderID)
        const valuesMatch = fullText.match(/VALUES\s*\(([^)]*(?:\([^)]*\)[^)]*)*)\)/i);
        if (!valuesMatch) {
          ordersErrores++;
          continue;
        }
        
        let valuesStr = valuesMatch[1];
        valuesStr = valuesStr.replace(/^\s*\d+\s*,/, ''); // Remover OrderID
        valuesStr = valuesStr.replace(/N'/g, "'"); // Limpiar Unicode
        
        // Construir INSERT con OrderID explícito
        const insertSQL = `INSERT INTO "Orders" ("OrderID", "CustomerID", "EmployeeID", "OrderDate", "RequiredDate", "ShippedDate", "ShipVia", "Freight", "ShipName", "ShipAddress", "ShipCity", "ShipRegion", "ShipPostalCode", "ShipCountry") VALUES (${originalOrderId}, ${valuesStr})`;
        
        // Insertar directamente (PostgreSQL permite insertar valores explícitos en SERIAL)
        await client.query(insertSQL);
        
        ordersInsertados++;
        
        if (ordersInsertados % 50 === 0) {
          process.stdout.write(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
        }
      } catch (error) {
        ordersErrores++;
        if (ordersErrores <= 5) {
          console.log(`\r   ❌ Error: ${error.message.substring(0, 100)}`);
        }
      }
    }
    
    // Ajustar secuencia al máximo OrderID + 1
    try {
      const maxResult = await client.query('SELECT MAX("OrderID") as max_id FROM "Orders";');
      const maxId = maxResult.rows[0].max_id || 0;
      if (maxId > 0) {
        await client.query(`SELECT setval('"Orders_OrderID_seq"', $1, true);`, [maxId]);
        console.log(`\n✅ Secuencia ajustada a ${maxId + 1}`);
      }
    } catch (error) {
      // Ignorar errores de secuencia
    }
    
    if (ordersInsertados > 0) {
      console.log(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
    }
    console.log(`\n   ✅ ${ordersInsertados} insertados, ❌ ${ordersErrores} errores\n`);
    
    // Resumen
    console.log('='.repeat(60));
    console.log('📊 RESUMEN');
    console.log('='.repeat(60));
    
    const result = await client.query('SELECT COUNT(*) as count, MIN("OrderID") as min_id, MAX("OrderID") as max_id FROM "Orders";');
    const row = result.rows[0];
    console.log(`   Orders: ${row.count} registros`);
    console.log(`   OrderID rango: ${row.min_id} - ${row.max_id}\n`);
    
    console.log('✅ ¡Orders recargados preservando OrderID originales!');
    
  } catch (error) {
    console.error('\n❌ Error fatal:', error.message);
  } finally {
    client.release();
    await pool.end();
  }
}

recargarOrders().catch(console.error);

