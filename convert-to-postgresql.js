const fs = require('fs');
const path = require('path');

console.log('🚀 Iniciando conversión de SQL Server a PostgreSQL...');

// Leer el archivo original
const inputFile = path.join(__dirname, 'instnwnd.sql');
const outputFile = path.join(__dirname, 'instnwnd_postgresql.sql');

if (!fs.existsSync(inputFile)) {
  console.error('❌ Error: No se encuentra el archivo instnwnd.sql');
  process.exit(1);
}

let content = fs.readFileSync(inputFile, 'utf8');

console.log('📝 Aplicando conversiones...');

// 1. Eliminar comandos SQL Server específicos
content = content.replace(/SET NOCOUNT ON\s*GO/gi, '');
content = content.replace(/SET DATEFORMAT\s+\w+\s*GO/gi, '');
content = content.replace(/SET quoted_identifier\s+\w+\s*GO/gi, '');

// 2. Eliminar todas las líneas con GO (separador de batch de SQL Server)
content = content.replace(/\s*GO\s*/gi, ';\n');

// 3. Eliminar verificaciones de sysobjects (SQL Server específico)
content = content.replace(/if\s+exists\s*\(select\s+\*\s+from\s+sysobjects[^)]+\)[^;]*;/gi, '');

// 4. Convertir tipos de datos
// IMPORTANTE: Convertir IDENTITY antes que otros tipos
content = content.replace(/"int"\s+IDENTITY\s*\(1,\s*1\)/gi, 'SERIAL');
content = content.replace(/\bIDENTITY\s*\(1,\s*1\)/gi, 'SERIAL');
content = content.replace(/\bnvarchar\s*\((\d+)\)/gi, 'VARCHAR($1)');
content = content.replace(/\bnchar\s*\((\d+)\)/gi, 'CHAR($1)');
content = content.replace(/\bntext\b/gi, 'TEXT');
content = content.replace(/\bimage\b/gi, 'BYTEA');
content = content.replace(/\bdatetime\b/gi, 'TIMESTAMP');
content = content.replace(/\b"int"\b/gi, 'INTEGER');
content = content.replace(/\b"money"\b/gi, 'NUMERIC(19,4)');
content = content.replace(/\b"smallint"\b/gi, 'SMALLINT');
content = content.replace(/\b"bit"\b/gi, 'BOOLEAN');
content = content.replace(/\b"real"\b/gi, 'REAL');

// 4.1 Limpiar tipos de datos duplicados o con comillas innecesarias
content = content.replace(/"INTEGER"/gi, 'INTEGER');
content = content.replace(/"TIMESTAMP"/gi, 'TIMESTAMP');
content = content.replace(/"TEXT"/gi, 'TEXT');
content = content.replace(/"BYTEA"/gi, 'BYTEA');
content = content.replace(/"NUMERIC\(19,4\)"/gi, 'NUMERIC(19,4)');
content = content.replace(/"BOOLEAN"/gi, 'BOOLEAN');

// 5. Eliminar CLUSTERED de PRIMARY KEY
content = content.replace(/\bPRIMARY KEY\s+CLUSTERED/gi, 'PRIMARY KEY');

// 6. Convertir funciones SQL Server a PostgreSQL
content = content.replace(/\bgetdate\(\)/gi, 'CURRENT_TIMESTAMP');

// 7. Eliminar o convertir schema dbo
content = content.replace(/"dbo"\./gi, '');
content = content.replace(/\[dbo\]\./gi, '');

// 8. Convertir nombres de objetos con espacios (quitar comillas dobles de dbo)
content = content.replace(/"dbo"\./gi, '');

// 9. Manejar fechas en formato mdy - PostgreSQL acepta varios formatos, pero mejor usar formato ISO
// Las fechas como '3/16/1998' las dejaremos como están, PostgreSQL puede interpretarlas con SET datestyle
content = content.replace(/SET DATEFORMAT\s+mdy/gi, "SET datestyle TO 'SQL, MDY'");

// 10. Eliminar líneas vacías múltiples
content = content.replace(/\n{3,}/g, '\n\n');

// 11. Agregar encabezado para PostgreSQL
const header = `-- ============================================
-- Script de Northwind Database convertido a PostgreSQL
-- Convertido desde SQL Server
-- ============================================
-- Este script crea las tablas y datos de la base de datos Northwind
-- Ejecutar en la base de datos 'northwind'

-- Configurar formato de fecha (opcional, PostgreSQL usa ISO por defecto)
-- SET datestyle TO 'SQL, MDY';

BEGIN;

`;

const footer = `

COMMIT;

-- ============================================
-- Conversión completada
-- ============================================
`;

content = header + content + footer;

// 12. Limpiar referencias a dbo en las constraints
content = content.replace(/REFERENCES\s+"dbo"\."/gi, 'REFERENCES "');
content = content.replace(/REFERENCES\s+\[dbo\]\."/gi, 'REFERENCES "');

// 13. Eliminar líneas que solo contengan espacios o comentarios GO
content = content.split('\n')
  .filter(line => !line.trim().match(/^GO\s*$/i))
  .join('\n');

console.log('💾 Guardando archivo convertido...');

// Guardar el archivo convertido
fs.writeFileSync(outputFile, content, 'utf8');

const originalSize = fs.statSync(inputFile).size;
const newSize = fs.statSync(outputFile).size;

console.log('✅ Conversión completada!');
console.log(`📊 Estadísticas:`);
console.log(`   - Archivo original: ${(originalSize / 1024).toFixed(2)} KB`);
console.log(`   - Archivo convertido: ${(newSize / 1024).toFixed(2)} KB`);
console.log(`   - Archivo guardado en: ${outputFile}`);
console.log('\n⚠️  NOTA: Revisa el archivo convertido antes de ejecutarlo.');
console.log('   Algunas conversiones pueden requerir ajustes manuales.');

