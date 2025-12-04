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
    console.log('📖 Leyendo archivo SQL...');
    const content = fs.readFileSync(sqlFile, 'utf8');
    const lines = content.split('\n');
    
    console.log('📝 Extrayendo y parseando INSERTs de Orders...\n');
    
    // Extraer INSERTs completos
    const ordersInserts = [];
    let currentInsert = null;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      
      // Detectar inicio
      if (trimmed.match(/^INSERT\s+(?:INTO\s+)?"Orders"/i)) {
        if (currentInsert) ordersInserts.push(currentInsert);
        currentInsert = {
          startLine: i,
          lines: [line]
        };
      } else if (currentInsert) {
        currentInsert.lines.push(line);
        
        // Si encontramos el siguiente INSERT o GO, terminar este
        if (trimmed.match(/^INSERT\s+(?:INTO\s+)?"Orders"/i) || trimmed.toUpperCase() === 'GO') {
          if (trimmed.match(/^INSERT\s+(?:INTO\s+)?"Orders"/i)) {
            // Guardar el anterior y empezar nuevo
            ordersInserts.push(currentInsert);
            currentInsert = {
              startLine: i,
              lines: [line]
            };
          } else {
            // GO - terminar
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
    
    console.log('📝 Procesando y cargando Orders...\n');
    
    let ordersInsertados = 0;
    let ordersErrores = 0;
    const errores = [];
    
    // Procesar cada INSERT
    for (let idx = 0; idx < ordersInserts.length; idx++) {
      const insertObj = ordersInserts[idx];
      
      try {
        // Unir todas las líneas
        const fullText = insertObj.lines.join(' ');
        
        // Extraer valores usando regex más robusto
        const valuesMatch = fullText.match(/VALUES\s*\(([^)]*(?:\([^)]*\)[^)]*)*)\)/i);
        
        if (!valuesMatch) {
          ordersErrores++;
          continue;
        }
        
        // Obtener los valores completos
        let valuesStr = valuesMatch[1];
        
        // Remover el primer valor (OrderID)
        valuesStr = valuesStr.replace(/^\s*\d+\s*,/, '');
        
        // Limpiar Unicode
        valuesStr = valuesStr.replace(/N'/g, "'");
        
        // Construir INSERT sin OrderID
        const insertSQL = `INSERT INTO "Orders" ("CustomerID", "EmployeeID", "OrderDate", "RequiredDate", "ShippedDate", "ShipVia", "Freight", "ShipName", "ShipAddress", "ShipCity", "ShipRegion", "ShipPostalCode", "ShipCountry") VALUES (${valuesStr})`;
        
        // Ejecutar
        await client.query(insertSQL);
        ordersInsertados++;
        
        if (ordersInsertados % 50 === 0) {
          process.stdout.write(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
        }
      } catch (error) {
        ordersErrores++;
        if (ordersErrores <= 5) {
          errores.push({
            numero: idx + 1,
            error: error.message.substring(0, 100)
          });
        }
      }
    }
    
    if (ordersInsertados > 0) {
      console.log(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
    }
    console.log(`\n   ✅ ${ordersInsertados} insertados, ❌ ${ordersErrores} errores`);
    
    if (errores.length > 0) {
      console.log('\n⚠️  Primeros errores:');
      errores.forEach((err, i) => {
        console.log(`   ${i + 1}. INSERT #${err.numero}: ${err.error}`);
      });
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
    console.error(error.stack);
  } finally {
    client.release();
    await pool.end();
  }
}

cargarOrders().catch(console.error);

