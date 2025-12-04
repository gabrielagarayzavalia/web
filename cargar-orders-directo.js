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
    
    console.log('📝 Extrayendo INSERTs de Orders...\n');
    
    // Extraer INSERTs de Orders línea por línea
    const ordersInserts = [];
    let currentInsert = null;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // Detectar inicio de INSERT Orders
      if (line.match(/^INSERT\s+(?:INTO\s+)?"Orders"/i)) {
        // Guardar INSERT anterior si existe
        if (currentInsert && currentInsert.values) {
          ordersInserts.push(currentInsert);
        }
        
        // Iniciar nuevo INSERT
        currentInsert = {
          columns: null,
          values: null,
          lines: [line]
        };
      }
      // Continuar agregando líneas al INSERT actual
      else if (currentInsert) {
        currentInsert.lines.push(line);
        
        // Detectar columnas
        if (line.match(/^\(["']?OrderID["']?/i) && !currentInsert.columns) {
          currentInsert.columns = line;
        }
        
        // Detectar VALUES
        if (line.match(/VALUES\s*\(/i) && !currentInsert.values) {
          currentInsert.values = line;
        }
        
        // Si la línea termina con ) y tenemos VALUES, el INSERT está completo
        if (line.includes(')') && currentInsert.values && line.match(/\)\s*$/)) {
          ordersInserts.push(currentInsert);
          currentInsert = null;
        }
        
        // Si encontramos GO, terminar
        if (line.toUpperCase() === 'GO') {
          if (currentInsert && currentInsert.values) {
            ordersInserts.push(currentInsert);
          }
          currentInsert = null;
        }
      }
    }
    
    // Agregar último INSERT
    if (currentInsert && currentInsert.values) {
      ordersInserts.push(currentInsert);
    }
    
    console.log(`   📊 ${ordersInserts.length} INSERTs de Orders encontrados\n`);
    
    console.log('📝 Cargando Orders...\n');
    
    let ordersInsertados = 0;
    let ordersErrores = 0;
    const errores = [];
    
    for (let idx = 0; idx < ordersInserts.length; idx++) {
      const insertObj = ordersInserts[idx];
      
      try {
        // Construir el INSERT completo
        let fullInsert = insertObj.lines.join(' ');
        
        // Limpiar
        fullInsert = fullInsert
          .replace(/N'/g, "'")
          .replace(/"dbo"\./g, '')
          .replace(/\s+/g, ' ')
          .trim();
        
        // Remover OrderID de columnas
        fullInsert = fullInsert.replace(/INSERT\s+(?:INTO\s+)?"Orders"\("OrderID",/i, 'INSERT INTO "Orders"(');
        
        // Remover OrderID del VALUES (primer número)
        fullInsert = fullInsert.replace(/VALUES\s*\(\s*(\d+)\s*,/i, 'VALUES(');
        
        // Asegurar INSERT INTO
        if (!fullInsert.match(/INSERT\s+INTO/i)) {
          fullInsert = fullInsert.replace(/INSERT\s+(["']?\w+)/i, 'INSERT INTO $1');
        }
        
        // Verificar que no tenga OrderID en las columnas antes de ejecutar
        const columnMatch = fullInsert.match(/INSERT\s+INTO\s+"Orders"\s*\(([^)]+)\)/i);
        if (columnMatch && columnMatch[1].includes('OrderID')) {
          continue; // Saltar este INSERT
        }
        
        // Ejecutar
        await client.query(fullInsert);
        ordersInsertados++;
        
        if (ordersInsertados % 50 === 0) {
          process.stdout.write(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
        }
      } catch (error) {
        ordersErrores++;
        if (ordersErrores <= 5) {
          errores.push({
            numero: idx + 1,
            error: error.message.substring(0, 150),
            insert: insertObj.lines.slice(0, 3).join(' ')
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
        console.log(`\n   ${i + 1}. INSERT #${err.numero}`);
        console.log(`      Error: ${err.error}`);
        console.log(`      SQL: ${err.insert}...`);
      });
    }
    
    // Resumen
    console.log('\n' + '='.repeat(60));
    console.log('📊 RESUMEN FINAL');
    console.log('='.repeat(60));
    
    const result = await client.query(`SELECT COUNT(*) as count FROM "Orders";`);
    console.log(`   Orders: ${result.rows[0].count} registros\n`);
    
    // Ver todas las tablas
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

cargarOrders().catch(console.error);

