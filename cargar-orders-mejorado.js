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
    
    console.log('📝 Extrayendo INSERTs de Orders (método mejorado)...\n');
    
    // Extraer INSERTs de Orders de forma más robusta
    const ordersInserts = [];
    let currentInsert = '';
    let inOrdersInsert = false;
    let openParens = 0;
    let hasValues = false;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      
      // Detectar inicio de INSERT Orders
      if (trimmed.match(/^INSERT\s+(?:INTO\s+)?"Orders"/i)) {
        // Si había un INSERT anterior incompleto, guardarlo
        if (currentInsert && hasValues) {
          ordersInserts.push(currentInsert.trim());
        }
        
        // Iniciar nuevo INSERT
        currentInsert = line;
        inOrdersInsert = true;
        hasValues = false;
        
        // Contar paréntesis iniciales
        openParens = (currentInsert.match(/\(/g) || []).length - (currentInsert.match(/\)/g) || []).length;
      } 
      // Si estamos dentro de un INSERT de Orders
      else if (inOrdersInsert) {
        // Agregar línea al INSERT actual
        currentInsert += '\n' + line;
        
        // Detectar si tiene VALUES
        if (trimmed.toUpperCase().includes('VALUES')) {
          hasValues = true;
        }
        
        // Contar paréntesis para saber cuándo está completo
        const lineOpenParens = (line.match(/\(/g) || []).length;
        const lineCloseParens = (line.match(/\)/g) || []).length;
        openParens += lineOpenParens - lineCloseParens;
        
        // Si encontramos GO, terminar este INSERT
        if (trimmed.toUpperCase() === 'GO') {
          if (currentInsert && hasValues) {
            ordersInserts.push(currentInsert.trim());
          }
          currentInsert = '';
          inOrdersInsert = false;
          openParens = 0;
          hasValues = false;
        }
        // Si los paréntesis están balanceados y tenemos VALUES, el INSERT está completo
        else if (openParens === 0 && hasValues && trimmed.includes(')')) {
          ordersInserts.push(currentInsert.trim());
          currentInsert = '';
          inOrdersInsert = false;
          openParens = 0;
          hasValues = false;
        }
      }
    }
    
    // Agregar el último INSERT si existe
    if (currentInsert && hasValues) {
      ordersInserts.push(currentInsert.trim());
    }
    
    console.log(`   📊 ${ordersInserts.length} INSERTs de Orders encontrados\n`);
    
    if (ordersInserts.length === 0) {
      console.log('⚠️  No se encontraron INSERTs. Buscando con método alternativo...\n');
      
      // Método alternativo: buscar patrones específicos
      const allText = content;
      const insertPattern = /INSERT\s+(?:INTO\s+)?"Orders"[\s\S]*?VALUES[\s\S]*?\)/gi;
      const matches = allText.match(insertPattern);
      
      if (matches && matches.length > 0) {
        console.log(`   ✅ Encontrados ${matches.length} INSERTs con regex alternativo\n`);
        ordersInserts.push(...matches.map(m => m.trim()));
      } else {
        console.log('❌ No se pudieron encontrar INSERTs con ningún método.');
        return;
      }
    }
    
    console.log('📝 Procesando y cargando Orders...\n');
    
    let ordersInsertados = 0;
    let ordersErrores = 0;
    const errores = [];
    
    for (let idx = 0; idx < ordersInserts.length; idx++) {
      const insert = ordersInserts[idx];
      
      try {
        // Limpiar el INSERT
        let insertLimpio = insert
          .replace(/N'/g, "'")  // Unicode strings
          .replace(/"dbo"\./g, '')
          .replace(/\[dbo\]\./g, '')
          .replace(/\n/g, ' ')  // Unir líneas
          .replace(/\s+/g, ' ')  // Múltiples espacios a uno
          .trim();
        
        // Remover OrderID de la lista de columnas
        insertLimpio = insertLimpio.replace(/INSERT\s+(?:INTO\s+)?"Orders"\("OrderID",/i, 'INSERT INTO "Orders"(');
        
        // Remover OrderID del VALUES (primer número después de VALUES)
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
            process.stdout.write(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
          }
        }
      } catch (error) {
        ordersErrores++;
        if (ordersErrores <= 10) {
          errores.push({
            numero: idx + 1,
            error: error.message,
            sql: insert.substring(0, 200)
          });
        }
      }
    }
    
    if (ordersInsertados > 0) {
      console.log(`\r   Progreso: ${ordersInsertados}/${ordersInserts.length}`);
    }
    console.log(`\n   ✅ ${ordersInsertados} insertados, ❌ ${ordersErrores} errores`);
    
    if (errores.length > 0) {
      console.log('\n⚠️  Primeros errores encontrados:');
      errores.slice(0, 5).forEach((err, i) => {
        console.log(`\n   ${i + 1}. INSERT #${err.numero}`);
        console.log(`      Error: ${err.error.substring(0, 100)}`);
      });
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
    if (error.stack) {
      console.error('\nStack:', error.stack.split('\n').slice(0, 5).join('\n'));
    }
  } finally {
    client.release();
    await pool.end();
  }
}

cargarOrders().catch(console.error);

