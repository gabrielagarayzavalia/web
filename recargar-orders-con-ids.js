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

async function recargarOrdersConIds() {
  const client = await pool.connect();
  
  try {
    await client.query("SET datestyle TO 'SQL, MDY';");
    console.log('✅ Formato de fecha configurado\n');

    // Primero, eliminar Orders existentes y resetear la secuencia
    console.log('🗑️  Eliminando Orders existentes...');
    await client.query('DELETE FROM "Orders";');
    await client.query('ALTER SEQUENCE "Orders_OrderID_seq" RESTART WITH 10248;');
    console.log('✅ Orders eliminados y secuencia reseteada\n');

    const sqlFile = path.join(__dirname, 'instnwnd.sql');
    console.log('📖 Leyendo archivo SQL...');
    const content = fs.readFileSync(sqlFile, 'utf8');
    const lines = content.split('\n');
    
    console.log('📝 Extrayendo INSERTs de Orders...\n');
    
    // Extraer INSERTs de Orders
    const ordersInserts = [];
    let currentInsert = null;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      
      // Detectar inicio
      if (trimmed.match(/^INSERT\s+(?:INTO\s+)?"Orders"/i)) {
        if (currentInsert) ordersInserts.push(currentInsert);
        currentInsert = {
          lines: [line]
        };
      } else if (currentInsert) {
        currentInsert.lines.push(line);
        
        // Si encontramos el siguiente INSERT o GO, terminar este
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
    console.log('📝 Cargando Orders con OrderID originales...\n');
    
    let ordersInsertados = 0;
    let ordersErrores = 0;
    
    for (let idx = 0; idx < ordersInserts.length; idx++) {
      const insertObj = ordersInserts[idx];
      
      try {
        // Unir todas las líneas
        const fullText = insertObj.lines.join(' ');
        
        // Extraer OrderID original y valores
        const orderIdMatch = fullText.match(/VALUES\s*\((\d+),/);
        if (!orderIdMatch) {
          ordersErrores++;
          continue;
        }
        
        const originalOrderId = parseInt(orderIdMatch[1]);
        
        // Extraer valores completos
        const valuesMatch = fullText.match(/VALUES\s*\(([^)]*(?:\([^)]*\)[^)]*)*)\)/i);
        if (!valuesMatch) {
          ordersErrores++;
          continue;
        }
        
        // Obtener los valores (sin OrderID que ya extrajimos)
        let valuesStr = valuesMatch[1];
        valuesStr = valuesStr.replace(/^\s*\d+\s*,/, ''); // Remover OrderID
        
        // Limpiar Unicode
        valuesStr = valuesStr.replace(/N'/g, "'");
        
        // Construir INSERT con OrderID explícito usando setval
        // Primero establecer el siguiente valor de la secuencia
        await client.query(`SELECT setval('"Orders_OrderID_seq"', $1, false);`, [originalOrderId - 1]);
        
        // Luego insertar con OrderID explícito
        const insertSQL = `INSERT INTO "Orders" ("OrderID", "CustomerID", "EmployeeID", "OrderDate", "RequiredDate", "ShippedDate", "ShipVia", "Freight", "ShipName", "ShipAddress", "ShipCity", "ShipRegion", "ShipPostalCode", "ShipCountry") VALUES ($1, ${valuesStr.replace(/([^,()]+)/g, (match, p1) => {
          const trimmed = p1.trim();
          if (trimmed === 'NULL') return 'NULL';
          if (trimmed.match(/^[\d.]+$/)) return trimmed;
          if (trimmed.match(/^'.*'$/)) return trimmed;
          return `'${trimmed.replace(/'/g, "''")}'`;
        })})`;
        
        // Mejor método: usar parámetros preparados
        const valuesArray = [];
        let currentValue = '';
        let inQuotes = false;
        let quoteChar = '';
        
        // Parsear valores manualmente
        const values = [];
        let inString = false;
        let currentVal = '';
        const cleanedValues = valuesStr;
        
        // Método más simple: construir SQL directo
        const directSQL = `INSERT INTO "Orders" ("OrderID", "CustomerID", "EmployeeID", "OrderDate", "RequiredDate", "ShippedDate", "ShipVia", "Freight", "ShipName", "ShipAddress", "ShipCity", "ShipRegion", "ShipPostalCode", "ShipCountry") VALUES (${originalOrderId}, ${valuesStr})`;
        
        // Establecer secuencia antes de insertar
        await client.query(`SELECT setval('"Orders_OrderID_seq"', $1, false);`, [originalOrderId]);
        
        // Ejecutar INSERT
        await client.query(directSQL);
        
        ordersInsertados++;
        
        if (ordersInsertados % 50 === 0) {
          process.stdout.write(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
        }
      } catch (error) {
        ordersErrores++;
        if (ordersErrores <= 5) {
          console.log(`\r   ❌ Error en INSERT ${idx + 1}: ${error.message.substring(0, 100)}`);
        }
      }
    }
    
    // Ajustar secuencia al máximo OrderID
    try {
      const maxResult = await client.query('SELECT MAX("OrderID") as max_id FROM "Orders";');
      const maxId = maxResult.rows[0].max_id || 0;
      await client.query(`SELECT setval('"Orders_OrderID_seq"', $1, true);`, [maxId]);
      console.log(`\n✅ Secuencia ajustada a ${maxId + 1}`);
    } catch (error) {
      console.log(`\n⚠️  No se pudo ajustar la secuencia: ${error.message}`);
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
    console.log(`   Orders: ${result.rows[0].count} registros`);
    console.log(`   OrderID min: ${result.rows[0].min_id}, max: ${result.rows[0].max_id}\n`);
    
    console.log('✅ ¡Orders recargados con OrderID originales!');
    
  } catch (error) {
    console.error('\n❌ Error fatal:', error.message);
    console.error(error.stack);
  } finally {
    client.release();
    await pool.end();
  }
}

recargarOrdersConIds().catch(console.error);

