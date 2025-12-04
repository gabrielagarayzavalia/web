const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432'),
  database: process.env.POSTGRES_DB || 'northwind',
  user: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD || 'postgres',
});

// Definiciones de tablas corregidas manualmente para PostgreSQL
const tablasSQL = [
  // Employees
  `CREATE TABLE IF NOT EXISTS "Employees" (
    "EmployeeID" SERIAL NOT NULL,
    "LastName" VARCHAR(20) NOT NULL,
    "FirstName" VARCHAR(10) NOT NULL,
    "Title" VARCHAR(30) NULL,
    "TitleOfCourtesy" VARCHAR(25) NULL,
    "BirthDate" TIMESTAMP NULL,
    "HireDate" TIMESTAMP NULL,
    "Address" VARCHAR(60) NULL,
    "City" VARCHAR(15) NULL,
    "Region" VARCHAR(15) NULL,
    "PostalCode" VARCHAR(10) NULL,
    "Country" VARCHAR(15) NULL,
    "HomePhone" VARCHAR(24) NULL,
    "Extension" VARCHAR(4) NULL,
    "Photo" BYTEA NULL,
    "Notes" TEXT NULL,
    "ReportsTo" INTEGER NULL,
    "PhotoPath" VARCHAR(255) NULL,
    CONSTRAINT "PK_Employees" PRIMARY KEY ("EmployeeID"),
    CONSTRAINT "FK_Employees_Employees" FOREIGN KEY ("ReportsTo") REFERENCES "Employees" ("EmployeeID"),
    CONSTRAINT "CK_Birthdate" CHECK ("BirthDate" < CURRENT_TIMESTAMP)
  );`,
  
  // Categories
  `CREATE TABLE IF NOT EXISTS "Categories" (
    "CategoryID" SERIAL NOT NULL,
    "CategoryName" VARCHAR(15) NOT NULL,
    "Description" TEXT NULL,
    "Picture" BYTEA NULL,
    CONSTRAINT "PK_Categories" PRIMARY KEY ("CategoryID")
  );`,
  
  // Customers
  `CREATE TABLE IF NOT EXISTS "Customers" (
    "CustomerID" CHAR(5) NOT NULL,
    "CompanyName" VARCHAR(40) NOT NULL,
    "ContactName" VARCHAR(30) NULL,
    "ContactTitle" VARCHAR(30) NULL,
    "Address" VARCHAR(60) NULL,
    "City" VARCHAR(15) NULL,
    "Region" VARCHAR(15) NULL,
    "PostalCode" VARCHAR(10) NULL,
    "Country" VARCHAR(15) NULL,
    "Phone" VARCHAR(24) NULL,
    "Fax" VARCHAR(24) NULL,
    CONSTRAINT "PK_Customers" PRIMARY KEY ("CustomerID")
  );`,
  
  // Shippers
  `CREATE TABLE IF NOT EXISTS "Shippers" (
    "ShipperID" SERIAL NOT NULL,
    "CompanyName" VARCHAR(40) NOT NULL,
    "Phone" VARCHAR(24) NULL,
    CONSTRAINT "PK_Shippers" PRIMARY KEY ("ShipperID")
  );`,
  
  // Suppliers
  `CREATE TABLE IF NOT EXISTS "Suppliers" (
    "SupplierID" SERIAL NOT NULL,
    "CompanyName" VARCHAR(40) NOT NULL,
    "ContactName" VARCHAR(30) NULL,
    "ContactTitle" VARCHAR(30) NULL,
    "Address" VARCHAR(60) NULL,
    "City" VARCHAR(15) NULL,
    "Region" VARCHAR(15) NULL,
    "PostalCode" VARCHAR(10) NULL,
    "Country" VARCHAR(15) NULL,
    "Phone" VARCHAR(24) NULL,
    "Fax" VARCHAR(24) NULL,
    "HomePage" TEXT NULL,
    CONSTRAINT "PK_Suppliers" PRIMARY KEY ("SupplierID")
  );`,
  
  // Orders
  `CREATE TABLE IF NOT EXISTS "Orders" (
    "OrderID" SERIAL NOT NULL,
    "CustomerID" CHAR(5) NULL,
    "EmployeeID" INTEGER NULL,
    "OrderDate" TIMESTAMP NULL,
    "RequiredDate" TIMESTAMP NULL,
    "ShippedDate" TIMESTAMP NULL,
    "ShipVia" INTEGER NULL,
    "Freight" NUMERIC(19,4) NULL DEFAULT 0,
    "ShipName" VARCHAR(40) NULL,
    "ShipAddress" VARCHAR(60) NULL,
    "ShipCity" VARCHAR(15) NULL,
    "ShipRegion" VARCHAR(15) NULL,
    "ShipPostalCode" VARCHAR(10) NULL,
    "ShipCountry" VARCHAR(15) NULL,
    CONSTRAINT "PK_Orders" PRIMARY KEY ("OrderID"),
    CONSTRAINT "FK_Orders_Customers" FOREIGN KEY ("CustomerID") REFERENCES "Customers" ("CustomerID"),
    CONSTRAINT "FK_Orders_Employees" FOREIGN KEY ("EmployeeID") REFERENCES "Employees" ("EmployeeID"),
    CONSTRAINT "FK_Orders_Shippers" FOREIGN KEY ("ShipVia") REFERENCES "Shippers" ("ShipperID")
  );`,
  
  // Products
  `CREATE TABLE IF NOT EXISTS "Products" (
    "ProductID" SERIAL NOT NULL,
    "ProductName" VARCHAR(40) NOT NULL,
    "SupplierID" INTEGER NULL,
    "CategoryID" INTEGER NULL,
    "QuantityPerUnit" VARCHAR(20) NULL,
    "UnitPrice" NUMERIC(19,4) NULL DEFAULT 0,
    "UnitsInStock" SMALLINT NULL DEFAULT 0,
    "UnitsOnOrder" SMALLINT NULL DEFAULT 0,
    "ReorderLevel" SMALLINT NULL DEFAULT 0,
    "Discontinued" BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT "PK_Products" PRIMARY KEY ("ProductID"),
    CONSTRAINT "FK_Products_Categories" FOREIGN KEY ("CategoryID") REFERENCES "Categories" ("CategoryID"),
    CONSTRAINT "FK_Products_Suppliers" FOREIGN KEY ("SupplierID") REFERENCES "Suppliers" ("SupplierID"),
    CONSTRAINT "CK_Products_UnitPrice" CHECK ("UnitPrice" >= 0),
    CONSTRAINT "CK_ReorderLevel" CHECK ("ReorderLevel" >= 0),
    CONSTRAINT "CK_UnitsInStock" CHECK ("UnitsInStock" >= 0),
    CONSTRAINT "CK_UnitsOnOrder" CHECK ("UnitsOnOrder" >= 0)
  );`,
  
  // Order Details
  `CREATE TABLE IF NOT EXISTS "Order Details" (
    "OrderID" INTEGER NOT NULL,
    "ProductID" INTEGER NOT NULL,
    "UnitPrice" NUMERIC(19,4) NOT NULL DEFAULT 0,
    "Quantity" SMALLINT NOT NULL DEFAULT 1,
    "Discount" REAL NOT NULL DEFAULT 0,
    CONSTRAINT "PK_Order_Details" PRIMARY KEY ("OrderID", "ProductID"),
    CONSTRAINT "FK_Order_Details_Orders" FOREIGN KEY ("OrderID") REFERENCES "Orders" ("OrderID"),
    CONSTRAINT "FK_Order_Details_Products" FOREIGN KEY ("ProductID") REFERENCES "Products" ("ProductID"),
    CONSTRAINT "CK_Discount" CHECK ("Discount" >= 0 AND "Discount" <= 1),
    CONSTRAINT "CK_Quantity" CHECK ("Quantity" > 0),
    CONSTRAINT "CK_UnitPrice" CHECK ("UnitPrice" >= 0)
  );`,
  
  // Region (debe ir antes de Territories)
  `CREATE TABLE IF NOT EXISTS "Region" (
    "RegionID" INTEGER NOT NULL,
    "RegionDescription" CHAR(50) NOT NULL,
    CONSTRAINT "PK_Region" PRIMARY KEY ("RegionID")
  );`,
  
  // Territories
  `CREATE TABLE IF NOT EXISTS "Territories" (
    "TerritoryID" VARCHAR(20) NOT NULL,
    "TerritoryDescription" CHAR(50) NOT NULL,
    "RegionID" INTEGER NOT NULL,
    CONSTRAINT "PK_Territories" PRIMARY KEY ("TerritoryID"),
    CONSTRAINT "FK_Territories_Region" FOREIGN KEY ("RegionID") REFERENCES "Region" ("RegionID")
  );`,
  
  // EmployeeTerritories
  `CREATE TABLE IF NOT EXISTS "EmployeeTerritories" (
    "EmployeeID" INTEGER NOT NULL,
    "TerritoryID" VARCHAR(20) NOT NULL,
    CONSTRAINT "PK_EmployeeTerritories" PRIMARY KEY ("EmployeeID", "TerritoryID"),
    CONSTRAINT "FK_EmployeeTerritories_Employees" FOREIGN KEY ("EmployeeID") REFERENCES "Employees" ("EmployeeID"),
    CONSTRAINT "FK_EmployeeTerritories_Territories" FOREIGN KEY ("TerritoryID") REFERENCES "Territories" ("TerritoryID")
  );`,
  
  // CustomerDemographics (debe ir antes de CustomerCustomerDemo)
  `CREATE TABLE IF NOT EXISTS "CustomerDemographics" (
    "CustomerTypeID" CHAR(10) NOT NULL,
    "CustomerDesc" TEXT NULL,
    CONSTRAINT "PK_CustomerDemographics" PRIMARY KEY ("CustomerTypeID")
  );`,
  
  // CustomerCustomerDemo
  `CREATE TABLE IF NOT EXISTS "CustomerCustomerDemo" (
    "CustomerID" CHAR(5) NOT NULL,
    "CustomerTypeID" CHAR(10) NOT NULL,
    CONSTRAINT "PK_CustomerCustomerDemo" PRIMARY KEY ("CustomerID", "CustomerTypeID"),
    CONSTRAINT "FK_CustomerCustomerDemo_Customers" FOREIGN KEY ("CustomerID") REFERENCES "Customers" ("CustomerID"),
    CONSTRAINT "FK_CustomerCustomerDemo_CustomerDemographics" FOREIGN KEY ("CustomerTypeID") REFERENCES "CustomerDemographics" ("CustomerTypeID")
  );`
];

async function crearTablas() {
  const client = await pool.connect();
  
  try {
    console.log('🗑️  Eliminando tablas existentes...');
    const tablas = [
      'EmployeeTerritories', 'Territories', 'Region',
      'CustomerCustomerDemo', 'CustomerDemographics',
      '"Order Details"', 'Products', 'Orders',
      'Suppliers', 'Shippers', 'Customers',
      'Categories', 'Employees'
    ];
    
    for (const tabla of tablas) {
      try {
        await client.query(`DROP TABLE IF EXISTS ${tabla} CASCADE;`);
      } catch (e) {
        // Ignorar errores
      }
    }
    
    console.log('\n📝 Creando tablas...\n');
    
    for (let i = 0; i < tablasSQL.length; i++) {
      try {
        await client.query(tablasSQL[i]);
        const nombreTabla = tablasSQL[i].match(/CREATE TABLE IF NOT EXISTS "?(\w+)"?/i)?.[1] || `Tabla ${i + 1}`;
        console.log(`✅ ${nombreTabla}`);
      } catch (error) {
        console.error(`❌ Error creando tabla ${i + 1}:`, error.message);
      }
    }
    
    // Crear índices
    console.log('\n📇 Creando índices...\n');
    const indices = [
      'CREATE INDEX IF NOT EXISTS "LastName" ON "Employees"("LastName");',
      'CREATE INDEX IF NOT EXISTS "PostalCode_Emp" ON "Employees"("PostalCode");',
      'CREATE INDEX IF NOT EXISTS "CategoryName" ON "Categories"("CategoryName");',
      'CREATE INDEX IF NOT EXISTS "City_Cust" ON "Customers"("City");',
      'CREATE INDEX IF NOT EXISTS "CompanyName_Cust" ON "Customers"("CompanyName");',
      'CREATE INDEX IF NOT EXISTS "PostalCode_Cust" ON "Customers"("PostalCode");',
      'CREATE INDEX IF NOT EXISTS "Region_Cust" ON "Customers"("Region");',
      'CREATE INDEX IF NOT EXISTS "CompanyName_Sup" ON "Suppliers"("CompanyName");',
      'CREATE INDEX IF NOT EXISTS "PostalCode_Sup" ON "Suppliers"("PostalCode");',
      'CREATE INDEX IF NOT EXISTS "CustomerID" ON "Orders"("CustomerID");',
      'CREATE INDEX IF NOT EXISTS "EmployeeID_Ord" ON "Orders"("EmployeeID");',
      'CREATE INDEX IF NOT EXISTS "OrderDate" ON "Orders"("OrderDate");',
      'CREATE INDEX IF NOT EXISTS "ShippedDate" ON "Orders"("ShippedDate");',
      'CREATE INDEX IF NOT EXISTS "ShipVia" ON "Orders"("ShipVia");',
      'CREATE INDEX IF NOT EXISTS "CategoriesProducts" ON "Products"("CategoryID");',
      'CREATE INDEX IF NOT EXISTS "ProductName" ON "Products"("ProductName");',
      'CREATE INDEX IF NOT EXISTS "SupplierID_Prod" ON "Products"("SupplierID");'
    ];
    
    for (const indice of indices) {
      try {
        await client.query(indice);
      } catch (error) {
        console.error(`❌ Error creando índice:`, error.message);
      }
    }
    
    console.log('\n✅ Índices creados');
    
    // Verificar tablas creadas
    const result = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `);
    
    console.log(`\n📊 Tablas creadas: ${result.rows.length}`);
    result.rows.forEach(row => {
      console.log(`   - ${row.table_name}`);
    });
    
    console.log('\n✅ ¡Tablas creadas exitosamente!');
    console.log('\n💡 Siguiente paso: Cargar los datos con los INSERTs del script original.');
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
  } finally {
    client.release();
    await pool.end();
  }
}

crearTablas().catch(console.error);

