# Configuración de Base de Datos con Docker

Este proyecto está configurado para usar PostgreSQL en Docker.

## Requisitos Previos

- Docker y Docker Compose instalados
- Node.js y npm instalados

## Pasos para Configurar la Base de Datos

### 1. Crear archivo de variables de entorno

Crea un archivo `.env.local` en la raíz del proyecto con las siguientes variables:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=northwind
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/northwind
```

### 2. Iniciar la base de datos con Docker

Ejecuta el siguiente comando para iniciar el contenedor de PostgreSQL:

```bash
docker-compose up -d
```

Esto iniciará PostgreSQL en un contenedor Docker. El servicio estará disponible en `localhost:5432`.

### 3. Verificar que la base de datos está corriendo

Para verificar que el contenedor está corriendo:

```bash
docker-compose ps
```

Para ver los logs:

```bash
docker-compose logs postgres
```

### 4. Conectarse a la base de datos (opcional)

Puedes conectarte directamente a la base de datos usando psql:

```bash
docker-compose exec postgres psql -U postgres -d northwind
```

O usando cualquier cliente de PostgreSQL como pgAdmin, DBeaver, etc., con estos datos:
- Host: `localhost`
- Port: `5432`
- Database: `northwind`
- Username: `postgres`
- Password: `postgres`

### 5. Detener la base de datos

Para detener el contenedor:

```bash
docker-compose down
```

Para detener y eliminar los datos (volúmenes):

```bash
docker-compose down -v
```

## Uso en el Código

La conexión a la base de datos está configurada en `lib/db.ts`. Puedes usar la función `query` para ejecutar consultas SQL:

```typescript
import { query } from '@/lib/db';

// Consulta simple
const result = await query('SELECT * FROM users');
console.log(result.rows);

// Consulta con parámetros
const user = await query('SELECT * FROM users WHERE id = $1', [1]);
console.log(user.rows[0]);
```

Para ver más ejemplos, consulta `lib/db.example.ts`.

## Notas Importantes

- El archivo `.env.local` está en `.gitignore` y no se subirá al repositorio
- Los datos de la base de datos se persisten en un volumen de Docker llamado `postgres_data`
- Si cambias las credenciales en el `.env.local`, asegúrate de actualizar también el `docker-compose.yml` si es necesario

