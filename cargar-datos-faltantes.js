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
    // Configurar formato de fecha
    await client.query("SET datestyle TO 'SQL, MDY';");
    console.log('✅ Formato de fecha configurado\n');

    const sqlFile = path.join(__dirname, 'instnwnd.sql');
    const content = fs.readFileSync(sqlFile, 'utf8');
    const lines = content.split('\n');
    
    console.log('📖 Extrayendo INSERTs...\n');
    
    // Función para limpiar INSERT
    function limpiarInsert(insert) {
      // Convertir N' a ' (Unicode)
      insert = insert.replace(/N'/g, "'");
      // Eliminar dbo schema
      insert = insert.replace(/"dbo"\./g, '').replace(/\[dbo\]\./g, '');
      // Limpiar espacios
      insert = insert.replace(/\s+/g, ' ').trim();
      return insert;
    }
    
    // Extraer INSERTs de Categories
    console.log('1️⃣  Preparando Categories...');
    const categoriesInserts = [];
    let inCategoryInsert = false;
    let categoryInsert = '';
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith('INSERT "Categories"') || line.startsWith('INSERT INTO "Categories"')) {
        if (categoryInsert) categoriesInserts.push(categoryInsert);
        categoryInsert = line;
        inCategoryInsert = true;
      } else if (inCategoryInsert) {
        if (line.toUpperCase() === 'GO' || (line === '' && categoryInsert.includes(')'))) {
          if (categoryInsert) categoriesInserts.push(categoryInsert);
          categoryInsert = '';
          inCategoryInsert = false;
        } else if (line && !line.startsWith('--')) {
          categoryInsert += ' ' + line;
        }
      }
    }
    if (categoryInsert) categoriesInserts.push(categoryInsert);
    
    // Limpiar y convertir Categories (omitir Picture o ponerla NULL)
    const categoriesLimpios = categoriesInserts
      .map(insert => {
        insert = limpiarInsert(insert);
        // Reemplazar la imagen binaria con NULL
        insert = insert.replace(/0x[0-9A-Fa-f]+/g, 'NULL');
        // Asegurar INSERT INTO
        if (!insert.match(/INSERT\s+INTO/i)) {
          insert = insert.replace(/INSERT\s+(["']?\w+)/i, 'INSERT INTO $1');
        }
        return insert;
      })
      .filter(insert => insert.length > 20);
    
    console.log(`   📊 ${categoriesLimpios.length} INSERTs de Categories preparados`);
    
    // Extraer INSERTs de Employees
    console.log('2️⃣  Preparando Employees...');
    const employeesInserts = [];
    let inEmployeeInsert = false;
    let employeeInsert = '';
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith('INSERT "Employees"') || line.startsWith('INSERT INTO "Employees"')) {
        if (employeeInsert) employeesInserts.push(employeeInsert);
        employeeInsert = line;
        inEmployeeInsert = true;
      } else if (inEmployeeInsert) {
        if (line.toUpperCase() === 'GO' || (line === '' && employeeInsert.includes(')'))) {
          if (employeeInsert) employeesInserts.push(employeeInsert);
          employeeInsert = '';
          inEmployeeInsert = false;
        } else if (line && !line.startsWith('--')) {
          employeeInsert += ' ' + line;
        }
      }
    }
    if (employeeInsert) employeesInserts.push(employeeInsert);
    
    // Limpiar Employees - Remover EmployeeID (SERIAL) y Photo
    const employeesLimpios = employeesInserts
      .map(insert => {
        insert = limpiarInsert(insert);
        // Remover EmployeeID del INSERT (es SERIAL)
        insert = insert.replace(/INSERT\s+(?:INTO\s+)?"Employees"\("EmployeeID",/i, 'INSERT INTO "Employees"(');
        insert = insert.replace(/INSERT\s+(?:INTO\s+)?"Employees"\s+VALUES\s*\(\s*\d+\s*,/i, 'INSERT INTO "Employees" VALUES(');
        // Remover Photo o ponerla NULL
        insert = insert.replace(/0x[0-9A-Fa-f]+/g, 'NULL');
        // Ajustar valores para que omitan EmployeeID
        // Esto es complejo, mejor hacerlo con una expresión más precisa
        const match = insert.match(/VALUES\s*\(\s*(\d+)\s*,/);
        if (match) {
          // Quitar el primer valor (EmployeeID)
          insert = insert.replace(/VALUES\s*\(\s*\d+\s*,/, 'VALUES(');
        }
        // Asegurar INSERT INTO
        if (!insert.match(/INSERT\s+INTO/i)) {
          insert = insert.replace(/INSERT\s+(["']?\w+)/i, 'INSERT INTO $1');
        }
        return insert;
      })
      .filter(insert => insert.length > 20);
    
    console.log(`   📊 ${employeesLimpios.length} INSERTs de Employees preparados`);
    
    // Cargar Categories primero
    console.log('\n📝 Cargando Categories...');
    let categoriesInsertados = 0;
    let categoriesErrores = 0;
    
    for (const insert of categoriesLimpios) {
      try {
        await client.query(insert);
        categoriesInsertados++;
      } catch (error) {
        categoriesErrores++;
        if (categoriesErrores <= 3) {
          console.log(`   ❌ Error: ${error.message.substring(0, 100)}`);
        }
      }
    }
    
    console.log(`   ✅ ${categoriesInsertados} insertados, ❌ ${categoriesErrores} errores\n`);
    
    // Cargar Employees
    console.log('📝 Cargando Employees...');
    let employeesInsertados = 0;
    let employeesErrores = 0;
    
    // Mejor estrategia: construir INSERTs manualmente sin EmployeeID
    const employeesData = [
      {last: 'Davolio', first: 'Nancy', title: 'Sales Representative', courtesy: 'Ms.', birth: '1948-12-08', hire: '1992-05-01', addr: '507 - 20th Ave. E.Apt. 2A', city: 'Seattle', region: 'WA', postal: '98122', country: 'USA', phone: '(206) 555-9857', ext: '5467', notes: 'Education includes a BA in psychology from Colorado State University in 1970.  She also completed "The Art of the Cold Call."  Nancy is a member of Toastmasters International.', reportsTo: null, photoPath: 'http://accweb/emmployees/davolio.bmp'},
      {last: 'Fuller', first: 'Andrew', title: 'Vice President, Sales', courtesy: 'Dr.', birth: '1952-02-19', hire: '1992-08-14', addr: '908 W. Capital Way', city: 'Tacoma', region: 'WA', postal: '98401', country: 'USA', phone: '(206) 555-9482', ext: '3457', notes: 'Andrew received his BTS commercial in 1974 and a Ph.D. in international marketing from the University of Dallas in 1981.  He is fluent in French and Italian and reads German.  He joined the company as a sales representative, was promoted to sales manager in January 1992 and to vice president of sales in March 1993.  Andrew is a member of the Sales Management Roundtable, the Seattle Chamber of Commerce, and the Pacific Rim Importers Association.', reportsTo: null, photoPath: 'http://accweb/emmployees/fuller.bmp'},
      {last: 'Leverling', first: 'Janet', title: 'Sales Representative', courtesy: 'Ms.', birth: '1963-08-30', hire: '1992-04-01', addr: '722 Moss Bay Blvd.', city: 'Kirkland', region: 'WA', postal: '98033', country: 'USA', phone: '(206) 555-3412', ext: '3355', notes: 'Janet has a BS degree in chemistry from Boston College (1984).  She has also completed a certificate program in food retailing management.  Janet was hired as a sales associate in 1991 and promoted to sales representative in February 1992.', reportsTo: 2, photoPath: 'http://accweb/emmployees/leverling.bmp'},
      {last: 'Peacock', first: 'Margaret', title: 'Sales Representative', courtesy: 'Mrs.', birth: '1937-09-19', hire: '1993-05-03', addr: '4110 Old Redmond Rd.', city: 'Redmond', region: 'WA', postal: '98052', country: 'USA', phone: '(206) 555-8122', ext: '5176', notes: 'Margaret holds a BA in English literature from Concordia College (1958) and an MA from the American Institute of Culinary Arts (1966).  She was assigned to the London office temporarily from July through November 1992.', reportsTo: 2, photoPath: 'http://accweb/emmployees/peacock.bmp'},
      {last: 'Buchanan', first: 'Steven', title: 'Sales Manager', courtesy: 'Mr.', birth: '1955-03-04', hire: '1993-10-17', addr: '14 Garrett Hill', city: 'London', region: null, postal: 'SW1 8JR', country: 'UK', phone: '(71) 555-4848', ext: '3453', notes: 'Steven Buchanan graduated from St. Andrews University, Scotland, with a BSC degree in 1976.  Upon joining the company as a sales representative in 1992, he spent 6 months in an orientation program at the Seattle office and then returned to his permanent post in London.  He was promoted to sales manager in March 1993.  Mr. Buchanan has completed the courses "Successful Telemarketing" and "International Sales Management."  He is fluent in French.', reportsTo: 2, photoPath: 'http://accweb/emmployees/buchanan.bmp'},
      {last: 'Suyama', first: 'Michael', title: 'Sales Representative', courtesy: 'Mr.', birth: '1963-07-02', hire: '1993-10-17', addr: 'Coventry House\nMiner Rd.', city: 'London', region: null, postal: 'EC2 7JR', country: 'UK', phone: '(71) 555-7773', ext: '428', notes: 'Michael is a graduate of Sussex University (MA, economics, 1983) and the University of California at Los Angeles (MBA, marketing, 1986).  He has also taken the courses "Multi-Cultural Selling" and "Time Management for the Sales Professional."  He is fluent in Japanese and can read and write French, Portuguese, and Spanish.', reportsTo: 5, photoPath: 'http://accweb/emmployees/davolio.bmp'},
      {last: 'King', first: 'Robert', title: 'Sales Representative', courtesy: 'Mr.', birth: '1960-05-29', hire: '1994-01-02', addr: 'Edgeham Hollow\nWinchester Way', city: 'London', region: null, postal: 'RG1 9SP', country: 'UK', phone: '(71) 555-5598', ext: '465', notes: 'Robert King served in the Peace Corps and traveled extensively before completing his degree in English at the University of Michigan in 1992, the year he joined the company.  After completing a course entitled "Selling in Europe," he was transferred to the London office in March 1993.', reportsTo: 5, photoPath: 'http://accweb/emmployees/davolio.bmp'},
      {last: 'Callahan', first: 'Laura', title: 'Inside Sales Coordinator', courtesy: 'Ms.', birth: '1958-01-09', hire: '1994-03-05', addr: '4726 - 11th Ave. N.E.', city: 'Seattle', region: 'WA', postal: '98105', country: 'USA', phone: '(206) 555-1189', ext: '2344', notes: 'Laura received a BA in psychology from the University of Washington.  She has also completed a course in business French.  She reads and writes French.', reportsTo: 2, photoPath: 'http://accweb/emmployees/davolio.bmp'},
      {last: 'Dodsworth', first: 'Anne', title: 'Sales Representative', courtesy: 'Ms.', birth: '1966-01-27', hire: '1994-11-15', addr: '7 Houndstooth Rd.', city: 'London', region: null, postal: 'WG2 7LT', country: 'UK', phone: '(71) 555-4444', ext: '452', notes: 'Anne has a BA degree in English from St. Lawrence College.  She is fluent in French and German.', reportsTo: 5, photoPath: 'http://accweb/emmployees/davolio.bmp'}
    ];
    
    for (const emp of employeesData) {
      try {
        const sql = `INSERT INTO "Employees" ("LastName", "FirstName", "Title", "TitleOfCourtesy", "BirthDate", "HireDate", "Address", "City", "Region", "PostalCode", "Country", "HomePhone", "Extension", "Photo", "Notes", "ReportsTo", "PhotoPath") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NULL, $14, $15, $16)`;
        await client.query(sql, [
          emp.last, emp.first, emp.title, emp.courtesy, emp.birth, emp.hire,
          emp.addr, emp.city, emp.region, emp.postal, emp.country, emp.phone, emp.ext,
          emp.notes, emp.reportsTo, emp.photoPath
        ]);
        employeesInsertados++;
      } catch (error) {
        employeesErrores++;
        console.log(`   ❌ Error insertando ${emp.first} ${emp.last}: ${error.message}`);
      }
    }
    
    console.log(`   ✅ ${employeesInsertados} insertados, ❌ ${employeesErrores} errores\n`);
    
    // Ahora extraer y cargar Products (necesita Categories y Suppliers)
    console.log('3️⃣  Preparando Products...');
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
    
    const productsLimpios = productsInserts
      .map(insert => {
        insert = limpiarInsert(insert);
        // Remover ProductID (SERIAL)
        insert = insert.replace(/INSERT\s+(?:INTO\s+)?"Products"\("ProductID",/i, 'INSERT INTO "Products"(');
        insert = insert.replace(/VALUES\s*\(\s*(\d+)\s*,/i, 'VALUES(');
        if (!insert.match(/INSERT\s+INTO/i)) {
          insert = insert.replace(/INSERT\s+(["']?\w+)/i, 'INSERT INTO $1');
        }
        return insert;
      })
      .filter(insert => insert.length > 20);
    
    console.log(`   📊 ${productsLimpios.length} INSERTs de Products preparados`);
    console.log('\n📝 Cargando Products...');
    
    let productsInsertados = 0;
    let productsErrores = 0;
    
    for (const insert of productsLimpios) {
      try {
        await client.query(insert);
        productsInsertados++;
        if (productsInsertados % 10 === 0) {
          process.stdout.write(`\r   Progreso: ${productsInsertados}/${productsLimpios.length}`);
        }
      } catch (error) {
        productsErrores++;
        if (productsErrores <= 5) {
          console.log(`\r   ❌ Error: ${error.message.substring(0, 80)}`);
        }
      }
    }
    
    if (productsInsertados > 0) console.log(`\r   Progreso: ${productsInsertados}/${productsLimpios.length}`);
    console.log(`   ✅ ${productsInsertados} insertados, ❌ ${productsErrores} errores\n`);
    
    // Extraer y cargar Orders
    console.log('4️⃣  Preparando Orders...');
    const ordersInserts = [];
    let inOrderInsert = false;
    let orderInsert = '';
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith('INSERT INTO "Orders"') || (line.startsWith('INSERT "Orders"') && line.includes('VALUES'))) {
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
    
    const ordersLimpios = ordersInserts
      .map(insert => {
        insert = limpiarInsert(insert);
        // Remover OrderID (SERIAL)
        insert = insert.replace(/INSERT\s+(?:INTO\s+)?"Orders"\("OrderID",/i, 'INSERT INTO "Orders"(');
        insert = insert.replace(/VALUES\s*\(\s*(\d+)\s*,/i, 'VALUES(');
        if (!insert.match(/INSERT\s+INTO/i)) {
          insert = insert.replace(/INSERT\s+(["']?\w+)/i, 'INSERT INTO $1');
        }
        return insert;
      })
      .filter(insert => insert.length > 20 && insert.includes('INSERT'));
    
    console.log(`   📊 ${ordersLimpios.length} INSERTs de Orders preparados`);
    console.log('\n📝 Cargando Orders...');
    
    let ordersInsertados = 0;
    let ordersErrores = 0;
    
    for (const insert of ordersLimpios) {
      try {
        await client.query(insert);
        ordersInsertados++;
        if (ordersInsertados % 50 === 0) {
          process.stdout.write(`\r   Progreso: ${ordersInsertados}/${ordersLimpios.length}`);
        }
      } catch (error) {
        ordersErrores++;
      }
    }
    
    if (ordersInsertados > 0) console.log(`\r   Progreso: ${ordersInsertados}/${ordersLimpios.length}`);
    console.log(`   ✅ ${ordersInsertados} insertados, ❌ ${ordersErrores} errores\n`);
    
    // Resumen final
    console.log('='.repeat(60));
    console.log('📊 RESUMEN FINAL');
    console.log('='.repeat(60));
    console.log(`✅ Categories: ${categoriesInsertados} registros`);
    console.log(`✅ Employees: ${employeesInsertados} registros`);
    console.log(`✅ Products: ${productsInsertados} registros`);
    console.log(`✅ Orders: ${ordersInsertados} registros`);
    
    // Verificar totales
    console.log('\n📊 Verificando registros en cada tabla:\n');
    const tablas = ['Categories', 'Employees', 'Products', 'Orders'];
    
    for (const tabla of tablas) {
      try {
        const result = await client.query(`SELECT COUNT(*) as count FROM "${tabla}";`);
        console.log(`   ${tabla.padEnd(15)}: ${result.rows[0].count} registros`);
      } catch (error) {
        console.log(`   ${tabla.padEnd(15)}: Error`);
      }
    }
    
    console.log('\n✅ ¡Carga de datos faltantes completada!');
    
  } catch (error) {
    console.error('\n❌ Error fatal:', error.message);
    console.error(error.stack);
  } finally {
    client.release();
    await pool.end();
  }
}

cargarDatosFaltantes().catch(console.error);

