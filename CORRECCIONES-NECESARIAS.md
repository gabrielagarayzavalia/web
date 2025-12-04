# Correcciones Necesarias en el Script Convertido

El archivo `instnwnd_postgresql.sql` tiene algunos problemas de conversión que necesitan ser corregidos manualmente antes de ejecutarlo.

## 🔧 Problemas Comunes y Soluciones

### 1. Tipos de Datos con Comillas Dobles

**Problema:**
```sql
"EmployeeID" "int" SERIAL NOT NULL
"BirthDate" "TIMESTAMP" NULL
"Photo" "BYTEA" NULL
```

**Corrección:**
```sql
"EmployeeID" SERIAL NOT NULL
"BirthDate" TIMESTAMP NULL
"Photo" BYTEA NULL
```

**Búsqueda y Reemplazo:**
- `"int" SERIAL` → `SERIAL`
- `"TIMESTAMP"` → `TIMESTAMP`
- `"BYTEA"` → `BYTEA`
- `"TEXT"` → `TEXT`
- `"money"` → `NUMERIC(19,4)`
- `"bit"` → `BOOLEAN`

### 2. Líneas Corruptas

Algunas líneas pueden tener contenido extraño como:
- `ry";`
- `Cate;ries`

Estas líneas deben ser eliminadas. Parecen ser restos de la eliminación de las verificaciones de `sysobjects`.

### 3. Verificaciones de Existencia

El script original tiene muchas verificaciones `if exists (select * from sysobjects...)` que fueron eliminadas. Esto está bien para PostgreSQL, pero asegúrate de que no queden líneas corruptas.

### 4. Procedimientos Almacenados

Los procedimientos almacenados de SQL Server no son compatibles directamente. Puedes:
- Omitirlos si no los necesitas
- Convertirlos a funciones PostgreSQL manualmente

### 5. Vistas

Las vistas pueden necesitar ajustes, especialmente si usan funciones específicas de SQL Server.

## 📝 Script de Corrección Rápida

Puedes usar estos comandos de búsqueda y reemplazo en tu editor:

1. Buscar: `"int" SERIAL` → Reemplazar: `SERIAL`
2. Buscar: `"TIMESTAMP"` → Reemplazar: `TIMESTAMP`
3. Buscar: `"BYTEA"` → Reemplazar: `BYTEA`
4. Buscar: `"TEXT"` → Reemplazar: `TEXT`
5. Buscar: `"money"` → Reemplazar: `NUMERIC(19,4)`
6. Buscar: `"bit"` → Reemplazar: `BOOLEAN`
7. Buscar: `"smallint"` → Reemplazar: `SMALLINT`
8. Buscar: `"real"` → Reemplazar: `REAL`
9. Eliminar líneas que contengan solo: `ry";` o similar

## ✅ Verificación Post-Corrección

Después de hacer las correcciones, prueba crear una tabla manualmente:

```sql
CREATE TABLE "Employees" (
	"EmployeeID" SERIAL NOT NULL,
	"LastName" VARCHAR(20) NOT NULL,
	"FirstName" VARCHAR(10) NOT NULL,
	"Title" VARCHAR(30) NULL,
	"BirthDate" TIMESTAMP NULL,
	CONSTRAINT "PK_Employees" PRIMARY KEY ("EmployeeID")
);
```

Si esto funciona, el resto del script debería funcionar después de las correcciones.

## 🚀 Alternativa: Ejecutar y Corregir Errores

Otra opción es ejecutar el script y corregir los errores a medida que aparecen. PostgreSQL te dirá exactamente qué está mal en cada sentencia.

