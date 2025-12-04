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

async function cargarOrderDetails() {
  const client = await pool.connect();
  
  try {
    await client.query("SET datestyle TO 'SQL, MDY';");
    console.log('✅ Formato de fecha configurado\n');

    const sqlFile = path.join(__dirname, 'instnwnd.sql');
    console.log('📖 Leyendo archivo SQL...');
    const content = fs.readFileSync(sqlFile, 'utf8');
    const lines = content.split('\n');
    
    console.log('📝 Extrayendo INSERTs de Order Details...\n');
    
    // Buscar INSERTs de Order Details
    const orderDetailsInserts = [];
    let currentInsert = null;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      
      // Detectar inicio - puede ser "Order Details" o "Order_Details"
      if (trimmed.match(/^INSERT\s+(?:INTO\s+)?"Order\s+Details"/i) || 
          trimmed.match(/^INSERT\s+(?:INTO\s+)?"Order_Details"/i)) {
        if (currentInsert) orderDetailsInserts.push(currentInsert);
        currentInsert = {
          lines: [line]
        };
      } else if (currentInsert) {
        currentInsert.lines.push(line);
        
        // Si encontramos el siguiente INSERT o GO, terminar este
        if (trimmed.match(/^INSERT/i) || trimmed.toUpperCase() === 'GO') {
          if (trimmed.match(/^INSERT/i) && !trimmed.match(/Order.*Details/i)) {
            orderDetailsInserts.push(currentInsert);
            currentInsert = null;
          } else if (trimmed.toUpperCase() === 'GO') {
            orderDetailsInserts.push(currentInsert);
            currentInsert = null;
          }
        }
      }
    }
    
    if (currentInsert) {
      orderDetailsInserts.push(currentInsert);
    }
    
    console.log(`   📊 ${orderDetailsInserts.length} INSERTs encontrados\n`);
    
    if (orderDetailsInserts.length === 0) {
      console.log('⚠️  No se encontraron INSERTs de Order Details.');
      console.log('   Buscando con método alternativo...\n');
      
      // Buscar en el contenido completo
      const allText = content;
      const pattern = /INSERT\s+(?:INTO\s+)?"Order\s+Details"[\s\S]*?VALUES[\s\S]*?\)/gi;
      const matches = allText.match(pattern);
      
      if (matches && matches.length > 0) {
        console.log(`   ✅ Encontrados ${matches.length} INSERTs con regex\n`);
        matches.forEach(match => {
          orderDetailsInserts.push({ lines: [match.trim()] });
        });
      }
    }
    
    console.log(`📝 Cargando Order Details (${orderDetailsInserts.length} INSERTs)...\n`);
    
    let insertados = 0;
    let errores = 0;
    const erroresList = [];
    
    for (let idx = 0; idx < orderDetailsInserts.length; idx++) {
      const insertObj = orderDetailsInserts[idx];
      
      try {
        // Unir líneas
        const fullText = insertObj.lines.join(' ');
        
        // Extraer valores
        const valuesMatch = fullText.match(/VALUES\s*\(([^)]*(?:\([^)]*\)[^)]*)*)\)/i);
        
        if (!valuesMatch) {
          errores++;
          continue;
        }
        
        let valuesStr = valuesMatch[1];
        
        // Limpiar
        valuesStr = valuesStr.replace(/N'/g, "'");
        
        // Construir INSERT - Order Details tiene todos los campos en VALUES
        const insertSQL = `INSERT INTO "Order Details" ("OrderID", "ProductID", "UnitPrice", "Quantity", "Discount") VALUES (${valuesStr})`;
        
        await client.query(insertSQL);
        insertados++;
        
        if (insertados % 100 === 0) {
          process.stdout.write(`\r   Progreso: ${insertados}/${orderDetailsInserts.length}`);
        }
      } catch (error) {
        errores++;
        if (errores <= 5) {
          erroresList.push({
            numero: idx + 1,
            error: error.message.substring(0, 100)
          });
        }
      }
    }
    
    if (insertados > 0) {
      console.log(`\r   Progreso: ${insertados}/${orderDetailsInserts.length}`);
    }
    console.log(`\n   ✅ ${insertados} insertados, ❌ ${errores} errores`);
    
    if (erroresList.length > 0) {
      console.log('\n⚠️  Primeros errores:');
      erroresList.forEach((err, i) => {
        console.log(`   ${i + 1}. INSERT #${err.numero}: ${err.error}`);
      });
    }
    
    // Resumen
    console.log('\n' + '='.repeat(60));
    console.log('📊 RESUMEN FINAL');
    console.log('='.repeat(60));
    
    try {
      const result = await client.query(`SELECT COUNT(*) as count FROM "Order Details";`);
      console.log(`   Order Details: ${result.rows[0].count} registros\n`);
    } catch (error) {
      console.log(`   Order Details: Error al contar\n`);
    }
    
    // Resumen de todas las tablas
    const tablas = ['Categories', 'Customers', 'Employees', 'Products', 'Orders', 'Order Details', 'Shippers', 'Suppliers'];
    for (const tabla of tablas) {
      try {
        const result = await client.query(`SELECT COUNT(*) as count FROM "${tabla}";`);
        console.log(`   ${tabla.padEnd(20)}: ${result.rows[0].count} registros`);
      } catch (error) {
        // Ignorar errores
      }
    }
    
    console.log('\n✅ ¡Carga de Order Details completada!');
    
  } catch (error) {
    console.error('\n❌ Error fatal:', error.message);
  } finally {
    client.release();
    await pool.end();
  }
}

cargarOrderDetails().catch(console.error);

