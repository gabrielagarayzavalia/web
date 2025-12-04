# 🗄️ Instalación de Base de Datos Northwind en PostgreSQL

Este documento explica cómo cargar la base de datos de ejemplo Northwind en tu PostgreSQL.

## 📋 Resumen Rápido

1. ✅ **Base de datos Docker configurada** - `northwind`
2. ✅ **Script de conversión creado** - Convierte SQL Server a PostgreSQL
3. ✅ **Script convertido generado** - `instnwnd_postgresql.sql`
4. ⚠️ **Requiere correcciones manuales** antes de ejecutar

## 🚀 Pasos para Ejecutar

### Paso 1: Asegurar que la base de datos está corriendo

```bash
npm run db:up
```

Verifica que está corriendo:
```bash
docker ps | grep web-postgres
```

### Paso 2: Convertir el script (si aún no está convertido)

El script ya está convertido en `instnwnd_postgresql.sql`, pero si necesitas reconvertir:

```bash
npm run db:convert
```

### Paso 3: Revisar y corregir el script convertido

**⚠️ IMPORTANTE**: El script convertido necesita correcciones manuales. Ver `CORRECCIONES-NECESARIAS.md` para los problemas comunes.

Principales correcciones necesarias:
- `"int" SERIAL` → `SERIAL`
- `"TIMESTAMP"` → `TIMESTAMP` (sin comillas)
- Eliminar líneas corruptas

### Paso 4: Ejecutar el script

**Opción A: Usar el script Node.js (muestra errores)**
```bash
npm run db:load
```

**Opción B: Ejecutar manualmente con psql**
```bash
npm run db:psql
```
Luego en psql:
```sql
\i instnwnd_postgresql.sql
```

**Opción C: Usar DBeaver u otro cliente gráfico**
1. Abre DBeaver
2. Conéctate a `localhost:5432`, base `northwind`
3. Abre el archivo `instnwnd_postgresql.sql`
4. Ejecuta las sentencias por partes

### Paso 5: Verificar

```sql
-- Ver todas las tablas
\dt

-- O en SQL:
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;
```

Deberías ver tablas como:
- Categories
- Customers
- Employees
- Orders
- Order Details
- Products
- Shippers
- Suppliers
- etc.

## 📁 Archivos Importantes

- **`instnwnd.sql`** - Script original de SQL Server
- **`instnwnd_postgresql.sql`** - Script convertido (requiere correcciones)
- **`convert-to-postgresql.js`** - Script de conversión
- **`ejecutar-northwind.js`** - Script para ejecutar el SQL convertido
- **`CORRECCIONES-NECESARIAS.md`** - Lista de correcciones necesarias
- **`RESUMEN-NORTHWIND.md`** - Resumen detallado del trabajo realizado

## 🆘 Solución de Problemas

### Error: "syntax error at or near..."

1. Revisa `CORRECCIONES-NECESARIAS.md`
2. Busca la línea del error en el script
3. Corrige según las indicaciones

### Error: "relation already exists"

Las tablas ya existen. Puedes:
- Eliminarlas primero: `DROP TABLE IF EXISTS "TablaName" CASCADE;`
- O continuar (algunos errores son esperados)

### Error: "column does not exist"

Verifica que las tablas se crearon en el orden correcto. Las foreign keys requieren que las tablas referenciadas existan primero.

## 💡 Recomendaciones

1. **Ejecutar por partes**: Primero las tablas, luego los datos
2. **Omitir vistas/procedimientos**: Si solo necesitas las tablas básicas
3. **Hacer backup**: Antes de ejecutar el script completo

## 📚 Documentación Adicional

- `README.DATABASE.md` - Configuración general de la base de datos
- `GUIA-EJECUTAR-NORTHWIND.md` - Guía detallada de ejecución
- `RESUMEN-NORTHWIND.md` - Resumen completo del trabajo
- `ejemplos-sql-correctos.sql` - Ejemplos de consultas SQL

## ✅ Después de Instalar

Una vez que la base de datos esté cargada, puedes:

1. **Probar consultas**:
   ```sql
   SELECT * FROM "Customers" LIMIT 10;
   SELECT * FROM "Products" LIMIT 10;
   ```

2. **Usar desde Node.js**:
   ```typescript
   import { query } from '@/lib/db';
   const customers = await query('SELECT * FROM "Customers" LIMIT 10');
   ```

3. **Desarrollar tu aplicación** con la base de datos Northwind lista

