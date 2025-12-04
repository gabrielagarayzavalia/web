# Solución: Error SQL "syntax error at or near ON"

## ¿Qué significa este error?

El error `SQL Error [42601]: ERROR: syntax error at or near "ON"` indica que PostgreSQL encontró un problema de sintaxis cerca de la palabra clave `ON` en tu consulta SQL. El número de posición (235) te indica exactamente dónde está el problema.

## Causas Comunes

### 1. **JOIN sin la palabra clave JOIN**

❌ **Incorrecto:**
```sql
SELECT * FROM orders o
  customers c ON o.customer_id = c.customer_id;
```

✅ **Correcto:**
```sql
SELECT * FROM orders o
  INNER JOIN customers c ON o.customer_id = c.customer_id;
```

### 2. **Falta coma antes del JOIN**

❌ **Incorrecto:**
```sql
SELECT * FROM orders o customers c
  ON o.customer_id = c.customer_id;
```

✅ **Correcto:**
```sql
SELECT * FROM orders o
  INNER JOIN customers c ON o.customer_id = c.customer_id;
```

### 3. **FOREIGN KEY mal formado**

❌ **Incorrecto:**
```sql
CREATE TABLE orders (
  order_id SERIAL PRIMARY KEY,
  customer_id INT,
  FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE CASCADE
);
```

Si falta algo antes de ON, sería incorrecto. Pero este ejemplo está correcto.

❌ **Incorrecto (falta la definición):**
```sql
CREATE TABLE orders (
  order_id SERIAL PRIMARY KEY,
  customer_id INT
  ON DELETE CASCADE
);
```

✅ **Correcto:**
```sql
CREATE TABLE orders (
  order_id SERIAL PRIMARY KEY,
  customer_id INT,
  CONSTRAINT fk_customer 
    FOREIGN KEY (customer_id) 
    REFERENCES customers(customer_id) 
    ON DELETE CASCADE
);
```

### 4. **Coma faltante o extra en SELECT con múltiples JOINs**

❌ **Incorrecto:**
```sql
SELECT o.order_id, o.order_date c.customer_name
FROM orders o
INNER JOIN customers c ON o.customer_id = c.customer_id;
```

✅ **Correcto:**
```sql
SELECT o.order_id, o.order_date, c.customer_name
FROM orders o
INNER JOIN customers c ON o.customer_id = c.customer_id;
```

### 5. **Múltiples JOINs sin comas correctas**

❌ **Incorrecto:**
```sql
SELECT * FROM orders o
  JOIN customers c ON o.customer_id = c.customer_id
  JOIN products p ON o.product_id = p.product_id
  JOIN suppliers s ON p.supplier_id = s.supplier_id;
```

Aunque esto parece correcto, si falta algo antes...

✅ **Correcto:**
```sql
SELECT * 
FROM orders o
  INNER JOIN customers c ON o.customer_id = c.customer_id
  INNER JOIN order_details od ON o.order_id = od.order_id
  INNER JOIN products p ON od.product_id = p.product_id;
```

## Cómo Depurar el Error

### 1. **Revisa la posición del error**

La posición 235 te dice exactamente dónde está el problema. En DBeaver:
- Resalta el texto alrededor de esa posición
- Revisa si falta un JOIN, una coma, o hay algo mal escrito

### 2. **Divide tu consulta**

Si tienes una consulta larga:
- Ejecuta cada JOIN por separado
- Añade los JOINs uno por uno para identificar cuál causa el problema

### 3. **Verifica la sintaxis básica**

Asegúrate de que cada JOIN tenga esta estructura:
```sql
FROM tabla1
  [INNER|LEFT|RIGHT|FULL] JOIN tabla2 ON condición
  [INNER|LEFT|RIGHT|FULL] JOIN tabla3 ON condición
```

### 4. **Revisa comillas y nombres de tablas**

Asegúrate de que:
- Los nombres de tablas/columnas estén correctamente escritos
- No haya comillas mal cerradas
- Los alias de tablas estén bien definidos

## Ejemplo Práctico: Consulta Northwind

Si estás trabajando con la base de datos Northwind, aquí tienes un ejemplo correcto:

```sql
SELECT 
  o.order_id,
  o.order_date,
  c.company_name AS customer_name,
  p.product_name,
  od.quantity,
  od.unit_price
FROM orders o
  INNER JOIN customers c ON o.customer_id = c.customer_id
  INNER JOIN order_details od ON o.order_id = od.order_id
  INNER JOIN products p ON od.product_id = p.product_id
WHERE o.order_date >= '1996-01-01'
ORDER BY o.order_date DESC;
```

## Pasos para Resolver

1. **Copia tu consulta SQL completa**
2. **Busca la posición 235** (o cerca de donde dice "ON")
3. **Revisa 5-10 caracteres antes y después** de esa posición
4. **Verifica que:**
   - Haya un JOIN antes de ON
   - No falten comas
   - La condición después de ON esté bien formada
   - No haya paréntesis sin cerrar

## Si Necesitas Ayuda

Si compartes la consulta SQL completa que estás ejecutando, puedo ayudarte a identificar el problema exacto. Copia y pega la consulta que está dando el error.


