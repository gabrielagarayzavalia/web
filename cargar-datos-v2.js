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

async function cargarDatos() {
  const client = await pool.connect();
  
  try {
    // Configurar formato de fecha
    await client.query("SET datestyle TO 'SQL, MDY';");
    console.log('✅ Formato de fecha configurado\n');

    console.log('📖 Leyendo archivo SQL original...');
    const sqlFile = path.join(__dirname, 'instnwnd.sql');
    const content = fs.readFileSync(sqlFile, 'utf8');
    
    // Leer línea por línea y extraer INSERTs
    const lines = content.split('\n');
    const inserts = [];
    let currentInsert = '';
    let inInsert = false;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // Detectar inicio de INSERT
      if (line.toUpperCase().startsWith('INSERT')) {
        // Guardar el INSERT anterior si existe
        if (currentInsert) {
          inserts.push(currentInsert.trim());
        }
        // Iniciar nuevo INSERT
        currentInsert = line;
        inInsert = true;
      } else if (inInsert) {
        // Si encontramos GO o una línea vacía después de INSERTs, terminar
        if (line.toUpperCase() === 'GO' || (line === '' && currentInsert.includes(')') && !currentInsert.match(/VALUES\s*$/))) {
          if (currentInsert) {
            inserts.push(currentInsert.trim());
            currentInsert = '';
          }
          inInsert = false;
        } else if (line && !line.startsWith('--')) {
          // Continuar agregando al INSERT actual
          currentInsert += ' ' + line;
        }
      }
    }
    
    // Agregar el último INSERT si existe
    if (currentInsert) {
      inserts.push(currentInsert.trim());
    }
    
    console.log(`📊 Encontrados ${inserts.length} INSERTs\n`);
    
    // Limpiar y convertir INSERTs
    const insertsLimpios = inserts
      .filter(insert => insert.length > 10)
      .map(insert => {
        // Convertir sintaxis SQL Server a PostgreSQL
        insert = insert.replace(/N'/g, "'"); // Unicode strings
        insert = insert.replace(/"dbo"\./g, ''); // Eliminar schema dbo
        insert = insert.replace(/\[dbo\]\./g, '');
        
        // Agregar INTO si no está (PostgreSQL lo requiere)
        if (!insert.match(/INSERT\s+INTO/i)) {
          insert = insert.replace(/INSERT\s+(["']?\w+["']?)/i, 'INSERT INTO $1');
        }
        
        // Limpiar espacios múltiples
        insert = insert.replace(/\s+/g, ' ');
        
        // Asegurar punto y coma al final
        if (!insert.trim().endsWith(';')) {
          insert = insert.trim() + ';';
        }
        
        return insert.trim();
      })
      .filter(insert => insert.toUpperCase().startsWith('INSERT INTO'));
    
    console.log(`✅ ${insertsLimpios.length} INSERTs limpios y convertidos\n`);
    
    // Agrupar por tabla
    const porTabla = {};
    insertsLimpios.forEach(insert => {
      const match = insert.match(/INSERT\s+INTO\s+["']?(\w+)/i);
      if (match) {
        const tabla = match[1];
        if (!porTabla[tabla]) porTabla[tabla] = [];
        porTabla[tabla].push(insert);
      }
    });
    
    console.log('📋 INSERTs por tabla:');
    Object.keys(porTabla).sort().forEach(tabla => {
      console.log(`   - ${tabla}: ${porTabla[tabla].length} registros`);
    });
    console.log();
    
    // Orden de ejecución
    const ordenEjecucion = [
      'Categories',
      'Customers',
      'Employees',
      'Shippers',
      'Suppliers',
      'Products',
      'Orders',
      'Order',  // Para "Order Details"
      'Region',
      'Territories',
      'CustomerDemographics',
      'CustomerCustomerDemo',
      'EmployeeTerritories'
    ];
    
    let totalInsertados = 0;
    let totalErrores = 0;
    const errores = [];
    
    // Ejecutar por tabla en orden
    for (const tablaBase of ordenEjecucion) {
      const tablasEncontradas = Object.keys(porTabla).filter(t => 
        t.toLowerCase() === tablaBase.toLowerCase() || 
        t.toLowerCase().startsWith(tablaBase.toLowerCase()) ||
        (tablaBase === 'Order' && t.toLowerCase().includes('order'))
      );
      
      for (const tablaReal of tablasEncontradas) {
        if (!porTabla[tablaReal] || porTabla[tablaReal].length === 0) continue;
        
        console.log(`📝 Insertando en "${tablaReal}"...`);
        let insertados = 0;
        let erroresTabla = 0;
        
        for (const insert of porTabla[tablaReal]) {
          try {
            await client.query(insert);
            insertados++;
            totalInsertados++;
            
            if (insertados % 10 === 0) {
              process.stdout.write(`\r   Progreso: ${insertados}/${porTabla[tablaReal].length}`);
            }
          } catch (error) {
            erroresTabla++;
            totalErrores++;
            
            if (erroresTabla <= 2) {
              errores.push({
                tabla: tablaReal,
                error: error.message,
                sql: insert.substring(0, 200)
              });
            }
          }
        }
        
        if (insertados > 0 && insertados % 10 !== 0) {
          console.log(`\r   Progreso: ${insertados}/${porTabla[tablaReal].length}`);
        }
        
        if (erroresTabla === 0) {
          console.log(`   ✅ ${insertados} registros insertados exitosamente\n`);
        } else {
          console.log(`   ✅ ${insertados} insertados, ❌ ${erroresTabla} errores\n`);
        }
      }
    }
    
    // Ejecutar tablas restantes
    const tablasRestantes = Object.keys(porTabla).filter(t => 
      !ordenEjecucion.some(oe => 
        t.toLowerCase() === oe.toLowerCase() || 
        t.toLowerCase().startsWith(oe.toLowerCase())
      )
    );
    
    for (const tabla of tablasRestantes) {
      if (!porTabla[tabla] || porTabla[tabla].length === 0) continue;
      
      console.log(`📝 Insertando en "${tabla}"...`);
      let insertados = 0;
      let erroresTabla = 0;
      
      for (const insert of porTabla[tabla]) {
        try {
          await client.query(insert);
          insertados++;
          totalInsertados++;
        } catch (error) {
          erroresTabla++;
          totalErrores++;
        }
      }
      
      console.log(`   ✅ ${insertados} insertados, ❌ ${erroresTabla} errores\n`);
    }
    
    // Resumen
    console.log('\n' + '='.repeat(60));
    console.log('📊 RESUMEN FINAL');
    console.log('='.repeat(60));
    console.log(`✅ Total insertados: ${totalInsertados}`);
    console.log(`❌ Total errores: ${totalErrores}`);
    
    if (errores.length > 0) {
      console.log('\n⚠️  Primeros errores:');
      errores.slice(0, 5).forEach((err, i) => {
        console.log(`\n${i + 1}. ${err.tabla}: ${err.error}`);
      });
    }
    
    // Verificar conteos
    console.log('\n📊 Registros en cada tabla:\n');
    const tablasVerificar = ['Categories', 'Customers', 'Employees', 'Products', 'Orders', 'Shippers', 'Suppliers', 'Order Details'];
    
    for (const tabla of tablasVerificar) {
      try {
        const result = await client.query(`SELECT COUNT(*) as count FROM "${tabla}";`);
        console.log(`   ${tabla.padEnd(20)}: ${result.rows[0].count} registros`);
      } catch (error) {
        // Ignorar errores de tablas que no existen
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

cargarDatos().catch(console.error);

