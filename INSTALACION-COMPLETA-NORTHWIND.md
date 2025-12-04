# Guía Completa: Instalación de Northwind Database en PostgreSQL

Esta guía te permite instalar la base de datos Northwind completa en cualquier contenedor Docker de PostgreSQL.

## 📋 Requisitos Previos

- Docker y Docker Compose instalados
- Node.js y npm instalados
- Archivo `instnwnd.sql` (script original de SQL Server)

## 🚀 Instalación Paso a Paso

### Paso 1: Configurar Docker Compose

Asegúrate de tener un archivo `docker-compose.yml` con PostgreSQL:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: web-postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-postgres}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-postgres}
      POSTGRES_DB: ${POSTGRES_DB:-northwind}
    ports:
      - "${POSTGRES_PORT:-5432}:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-postgres}"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
```

### Paso 2: Crear archivo de variables de entorno

Crea `.env.local` con:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=northwind
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/northwind
```

### Paso 3: Instalar dependencias

```bash
npm install pg @types/pg
```

### Paso 4: Iniciar la base de datos

```bash
npm run db:up
# O directamente:
docker-compose up -d
```

Espera unos segundos a que la base de datos esté lista (healthy).

### Paso 5: Ejecutar instalación completa

**Opción A: Script único (Recomendado)**

```bash
node instalar-northwind-completo.js
```

Este script hace todo automáticamente:
- Crea las tablas
- Carga todos los datos en orden correcto
- Resuelve dependencias
- Maneja campos SERIAL y tipos boolean

**Opción B: Scripts paso a paso**

```bash
# 1. Crear tablas
node crear-tablas-northwind.js

# 2. Cargar Categories y Employees
node cargar-datos-faltantes.js

# 3. Cargar Products
node cargar-productos-orders.js

# 4. Cargar Orders (preservando IDs originales)
node recargar-orders-preservando-ids.js

# 5. Cargar Order Details
node cargar-order-details.js
```

### Paso 6: Verificar instalación

```bash
npm run db:psql
```

Luego en psql:
```sql
SELECT 'Categories' as tabla, COUNT(*) FROM "Categories"
UNION ALL SELECT 'Customers', COUNT(*) FROM "Customers"
UNION ALL SELECT 'Employees', COUNT(*) FROM "Employees"
UNION ALL SELECT 'Products', COUNT(*) FROM "Products"
UNION ALL SELECT 'Orders', COUNT(*) FROM "Orders"
UNION ALL SELECT 'Order Details', COUNT(*) FROM "Order Details"
UNION ALL SELECT 'Shippers', COUNT(*) FROM "Shippers"
UNION ALL SELECT 'Suppliers', COUNT(*) FROM "Suppliers";
```

Deberías ver:
- Categories: 8
- Customers: 91
- Employees: 9
- Products: 89
- Orders: 830
- Order Details: 2,155
- Shippers: 3
- Suppliers: 29

## 📦 Archivos Necesarios

Para replicar en otro proyecto, necesitas estos archivos:

### Archivos esenciales:
1. `docker-compose.yml` - Configuración Docker
2. `instnwnd.sql` - Script original de SQL Server
3. `instalar-northwind-completo.js` - Script maestro (ver abajo)
4. `package.json` - Con dependencias pg y @types/pg

### Archivos de scripts (alternativa paso a paso):
- `crear-tablas-northwind.js`
- `cargar-datos-faltantes.js`
- `cargar-productos-orders.js`
- `recargar-orders-preservando-ids.js`
- `cargar-order-details.js`

## 🔄 Replicar en Otro Proyecto

1. Copia `docker-compose.yml` al nuevo proyecto
2. Copia `instnwnd.sql` al nuevo proyecto
3. Copia `instalar-northwind-completo.js` al nuevo proyecto
4. Instala dependencias: `npm install pg @types/pg`
5. Crea `.env.local` con las variables
6. Ejecuta: `node instalar-northwind-completo.js`

## 📝 Comandos Útiles

```bash
# Iniciar base de datos
npm run db:up

# Detener base de datos
npm run db:down

# Ver logs
npm run db:logs

# Conectarse a psql
npm run db:psql

# Ver estado del contenedor
docker ps | grep postgres
```

## ⚠️ Notas Importantes

1. **Backup antes de recargar**: Si ya tienes datos, haz backup antes de ejecutar los scripts
2. **Orden de carga**: Es crítico respetar el orden para las foreign keys
3. **OrderID originales**: Orders se carga preservando IDs originales para que Order Details funcione
4. **Tiempo de carga**: El proceso completo puede tomar 1-2 minutos

## 🆘 Solución de Problemas

### Error: "relation already exists"
- Las tablas ya existen
- Opción: Eliminar y recrear (`npm run db:down -v` y volver a empezar)

### Error: "connection refused"
- La base de datos no está corriendo
- Verifica: `docker ps | grep postgres`
- Inicia: `npm run db:up`

### Error: "duplicate key"
- Ya hay datos cargados
- Opción: Eliminar datos existentes o hacer backup primero

---

**Última actualización:** $(Get-Date)
**Versión:** 1.0
**Estado:** ✅ Probado y funcional

