# 🔄 Replicar Northwind Database en Otro Proyecto

Guía rápida para replicar la base de datos Northwind completa en un nuevo proyecto Docker.

## ⚡ Inicio Rápido (5 pasos)

### Paso 1: Copiar Archivos

Copia estos archivos a tu nuevo proyecto:

```
✅ docker-compose.yml
✅ instnwnd.sql
✅ instalar-northwind-completo.js
✅ package.json (o solo las dependencias)
```

### Paso 2: Crear Variables de Entorno

Crea `.env.local` con:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=northwind
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/northwind
```

### Paso 3: Instalar Dependencias

```bash
npm install pg @types/pg
```

### Paso 4: Iniciar Docker

```bash
docker-compose up -d
```

Espera 10-15 segundos a que la base esté lista.

### Paso 5: Ejecutar Instalación

```bash
node instalar-northwind-completo.js
```

Espera 1-2 minutos... ¡Listo! 🎉

## 📋 Checklist Completo

- [ ] Docker y Docker Compose instalados
- [ ] Node.js y npm instalados
- [ ] Archivo `docker-compose.yml` copiado
- [ ] Archivo `instnwnd.sql` copiado
- [ ] Script `instalar-northwind-completo.js` copiado
- [ ] Archivo `.env.local` creado
- [ ] Dependencias instaladas (`npm install pg @types/pg`)
- [ ] Docker corriendo (`docker-compose up -d`)
- [ ] Script ejecutado (`node instalar-northwind-completo.js`)
- [ ] Verificación exitosa (ver resumen al final)

## 🔍 Verificar Instalación

Después de ejecutar el script, deberías ver:

```
============================================================
📊 RESUMEN FINAL
============================================================
   Categories          : 8 registros
   Customers           : 91 registros
   Employees           : 9 registros
   Products            : 89 registros
   Orders              : 830 registros
   Order Details       : 2155 registros
   Shippers            : 3 registros
   Suppliers           : 29 registros

✅ ¡Instalación completada exitosamente!
```

O verifica manualmente:

```bash
npm run db:psql
```

Luego en psql:
```sql
SELECT 'Categories' as tabla, COUNT(*) as total FROM "Categories"
UNION ALL SELECT 'Customers', COUNT(*) FROM "Customers"
UNION ALL SELECT 'Employees', COUNT(*) FROM "Employees"
UNION ALL SELECT 'Products', COUNT(*) FROM "Products"
UNION ALL SELECT 'Orders', COUNT(*) FROM "Orders"
UNION ALL SELECT 'Order Details', COUNT(*) FROM "Order Details";
```

## 📝 Comandos Útiles

```bash
# Iniciar base de datos
docker-compose up -d

# Detener base de datos
docker-compose down

# Ver logs
docker-compose logs -f postgres

# Conectarse a psql
docker-compose exec postgres psql -U postgres -d northwind

# Ver estado
docker ps | grep postgres

# Eliminar todo y empezar de nuevo
docker-compose down -v
docker-compose up -d
node instalar-northwind-completo.js
```

## ⚠️ Solución de Problemas

### Error: "connection refused"
- Verifica que Docker esté corriendo: `docker ps`
- Verifica que el contenedor esté healthy: `docker ps | grep postgres`
- Espera unos segundos más y vuelve a intentar

### Error: "relation already exists"
- Las tablas ya existen
- El script las eliminará y recreará automáticamente
- Si persiste: `docker-compose down -v` y vuelve a empezar

### Error: "module not found"
- Instala dependencias: `npm install pg @types/pg`
- Verifica que `node_modules` exista

### Error: "cannot find module"
- Verifica que todos los archivos estén en el mismo directorio
- Verifica que `instnwnd.sql` esté presente

## 🎯 Resultado Final

Después de completar estos pasos tendrás:

- ✅ PostgreSQL corriendo en Docker
- ✅ Base de datos `northwind` creada
- ✅ 10 tablas con estructura completa
- ✅ 3,214 registros cargados
- ✅ Todas las relaciones funcionando
- ✅ Lista para usar en tu aplicación

## 📦 Archivos Mínimos Necesarios

Solo necesitas estos 4 archivos para replicar:

1. `docker-compose.yml`
2. `instnwnd.sql`
3. `instalar-northwind-completo.js`
4. `.env.local`

---

**Tiempo estimado:** 5-10 minutos
**Dificultad:** ⭐⭐☆☆☆ (Fácil)

