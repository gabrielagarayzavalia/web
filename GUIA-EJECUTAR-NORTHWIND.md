# Guía para Ejecutar el Script Northwind en PostgreSQL

## Problema

El archivo `instnwnd.sql` es un script de SQL Server que necesita ser convertido a PostgreSQL. La conversión automática puede tener problemas, especialmente con:
- Procedimientos almacenados (no son compatibles directamente)
- Vistas con sintaxis SQL Server específica
- Tipos de datos diferentes
- Funciones y operadores específicos

## Opción 1: Usar una versión PostgreSQL existente (Recomendado)

Si existe una versión PostgreSQL del script Northwind, es mejor usarla directamente.

## Opción 2: Ejecutar el script convertido por partes

El script convertido (`instnwnd_postgresql.sql`) necesita revisión manual. Puedes ejecutarlo por partes:

### Paso 1: Ejecutar solo las tablas principales

Primero, ejecuta solo las definiciones de tablas sin los datos:

```bash
# Conectarte a la base de datos
npm run db:psql

# O usando Docker directamente
docker-compose exec postgres psql -U postgres -d northwind
```

Luego, ejecuta solo las secciones CREATE TABLE del script.

### Paso 2: Verificar errores

PostgreSQL te mostrará los errores específicos. Los problemas comunes son:

1. **Tipos de datos**: `"int" SERIAL` debería ser solo `SERIAL`
2. **Comillas en tipos**: `"TIMESTAMP"` debería ser `TIMESTAMP`
3. **NULL vs NOT NULL**: Verificar las restricciones
4. **DEFAULT values**: Algunos defaults pueden necesitar ajuste

### Paso 3: Ejecutar los INSERTs

Una vez que las tablas estén creadas, ejecuta los INSERTs.

## Opción 3: Crear las tablas manualmente (Para desarrollo rápido)

Si solo necesitas una estructura básica para desarrollo, puedes crear las tablas principales manualmente usando el script simplificado que proporcionamos.

## Verificación

Después de ejecutar el script, verifica que las tablas se crearon:

```sql
\dt
```

Deberías ver tablas como:
- Customers
- Orders
- Products
- Employees
- Categories
- Suppliers
- Shippers
- Order Details
- etc.

## Siguientes pasos

Una vez que las tablas estén creadas, puedes:
1. Ejecutar consultas de ejemplo (ver `ejemplos-sql-correctos.sql`)
2. Usar la conexión desde Node.js (ver `lib/db.ts`)
3. Desarrollar tu aplicación

