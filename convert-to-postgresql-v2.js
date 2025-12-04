const fs = require('fs');
const path = require('path');

console.log('🚀 Iniciando conversión mejorada de SQL Server a PostgreSQL...');

// Leer el archivo original
const inputFile = path.join(__dirname, 'instnwnd.sql');
const outputFile = path.join(__dirname, 'instnwnd_postgresql_fixed.sql');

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

// 2. Eliminar verificaciones de sysobjects completas (incluyendo las líneas DROP)
content = content.replace(/if\s+exists\s*\(select\s+\*\s+from\s+sysobjects[^)]+\)[^;]*;\s*GO\s*/gi, '');
content = content.replace(/if\s+exists\s*\(select\s+\*\s+from\s+sysobjects[^)]+\)\s*GO\s*[^;]*;\s*GO\s*/gi, '');

// 3. Eliminar todas las líneas con GO (separador de batch de SQL Server)
// Primero convertir GO a punto y coma
content = content.replace(/\s*GO\s*/gi, ';\n');

// 4. Eliminar líneas corruptas (restos de la eliminación anterior)
// Líneas que solo tienen texto como "ry"; o similares
content = content.split('\n')
  .filter(line => {
    const trimmed = line.trim();
    // Eliminar líneas que son solo restos corruptos
    if (trimmed.match(/^[a-z]{1,3}"?;?\s*$/i) && !trimmed.match(/^(CREATE|INSERT|SELECT|UPDATE|DELETE|DROP|ALTER|BEGIN|COMMIT|END)/i)) {
      return false;
    }
    // Eliminar líneas que son solo comentarios con GO
    if (trimmed.match(/^--.*GO/i)) {
      return false;
    }
    return true;
  })
  .join('\n');

// 5. Convertir tipos de datos - ORDEN IMPORTANTE
// Primero IDENTITY antes de otros cambios
content = content.replace(/"int"\s+IDENTITY\s*\(1,\s*1\)/gi, 'SERIAL');
content = content.replace(/\bIDENTITY\s*\(1,\s*1\)/gi, 'SERIAL');

// Convertir tipos de datos comunes
content = content.replace(/\bnvarchar\s*\((\d+)\)/gi, 'VARCHAR($1)');
content = content.replace(/\bnchar\s*\((\d+)\)/gi, 'CHAR($1)');
content = content.replace(/\bntext\b/gi, 'TEXT');
content = content.replace(/\bimage\b/gi, 'BYTEA');
content = content.replace(/\bdatetime\b/gi, 'TIMESTAMP');

// Eliminar comillas dobles de tipos de datos
content = content.replace(/"int"/gi, 'INTEGER');
content = content.replace(/"money"/gi, 'NUMERIC(19,4)');
content = content.replace(/"smallint"/gi, 'SMALLINT');
content = content.replace(/"bit"/gi, 'BOOLEAN');
content = content.replace(/"real"/gi, 'REAL');
content = content.replace(/"TIMESTAMP"/gi, 'TIMESTAMP');
content = content.replace(/"BYTEA"/gi, 'BYTEA');
content = content.replace(/"TEXT"/gi, 'TEXT');

// 6. Eliminar CLUSTERED de PRIMARY KEY
content = content.replace(/\bPRIMARY KEY\s+CLUSTERED/gi, 'PRIMARY KEY');

// 7. Convertir funciones SQL Server a PostgreSQL
content = content.replace(/\bgetdate\(\)/gi, 'CURRENT_TIMESTAMP');

// 8. Eliminar o convertir schema dbo
content = content.replace(/"dbo"\./gi, '');
content = content.replace(/\[dbo\]\./gi, '');

// 9. Corregir nombres de tablas/columnas corruptas
content = content.replace(/"Cate;\s*ries"/gi, '"Categories"');
content = content.replace(/"Cate;\s*ryID"/gi, '"CategoryID"');
content = content.replace(/"Cate;\s*ryName"/gi, '"CategoryName"');

// 10. Corregir referencias en FOREIGN KEY y otras cláusulas
content = content.replace(/REFERENCES\s+"dbo"\."/gi, 'REFERENCES "');
content = content.replace(/REFERENCES\s+\[dbo\]\."/gi, 'REFERENCES "');

// 11. Limpiar espacios múltiples y líneas vacías
content = content.replace(/[ \t]{3,}/g, '  ');
content = content.replace(/\n{3,}/g, '\n\n');

// 12. Corregir CHECK constraints que usan nombres sin comillas
// BirthDate debería ser "BirthDate" si la columna tiene comillas
content = content.replace(/CHECK\s+\((\w+)\s+</gi, 'CHECK ("$1" <');

// 13. Agregar encabezado
const header = `-- ============================================
-- Script de Northwind Database convertido a PostgreSQL
-- Convertido desde SQL Server
-- Versión: 2.0 (Mejorada)
-- ============================================
-- Este script crea las tablas y datos de la base de datos Northwind
-- Ejecutar en la base de datos 'northwind'

-- Configurar formato de fecha (opcional)
SET datestyle TO 'SQL, MDY';

BEGIN;

`;

const footer = `

COMMIT;

-- ============================================
-- Conversión completada
-- ============================================
`;

content = header + content + footer;

// 14. Eliminar líneas que solo contengan comentarios GO o similares
content = content.split('\n')
  .filter(line => {
    const trimmed = line.trim();
    // Eliminar líneas que son solo "ry"; o similares
    if (trimmed.match(/^[a-z]{1,3}"?;?\s*$/i) && trimmed.length < 10) {
      return false;
    }
    return true;
  })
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
console.log('\n⚠️  NOTA: El script ha sido mejorado pero aún puede requerir revisión.');
console.log('   Ejecuta el script y corrige los errores que aparezcan.');

