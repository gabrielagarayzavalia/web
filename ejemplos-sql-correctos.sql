-- Ejemplos de consultas SQL correctas para la base de datos Northwind
-- Úsalos como referencia para evitar el error "syntax error at or near ON"

-- ============================================
-- EJEMPLO 1: JOIN simple
-- ============================================
SELECT 
  o.order_id,
  o.order_date,
  c.company_name AS customer_name
FROM orders o
  INNER JOIN customers c ON o.customer_id = c.customer_id
LIMIT 10;

-- ============================================
-- EJEMPLO 2: Múltiples JOINs
-- ============================================
SELECT 
  o.order_id,
  o.order_date,
  c.company_name AS customer_name,
  p.product_name,
  od.quantity,
  od.unit_price,
  (od.quantity * od.unit_price) AS total
FROM orders o
  INNER JOIN customers c ON o.customer_id = c.customer_id
  INNER JOIN order_details od ON o.order_id = od.order_id
  INNER JOIN products p ON od.product_id = p.product_id
WHERE o.order_date >= '1996-01-01'
ORDER BY o.order_date DESC;

-- ============================================
-- EJEMPLO 3: LEFT JOIN (para incluir todos los registros de la tabla izquierda)
-- ============================================
SELECT 
  p.product_name,
  c.category_name
FROM products p
  LEFT JOIN categories c ON p.category_id = c.category_id;

-- ============================================
-- EJEMPLO 4: Múltiples JOINs con condiciones WHERE
-- ============================================
SELECT 
  e.first_name || ' ' || e.last_name AS employee_name,
  o.order_id,
  o.order_date,
  c.company_name AS customer_name
FROM orders o
  INNER JOIN employees e ON o.employee_id = e.employee_id
  INNER JOIN customers c ON o.customer_id = c.customer_id
WHERE o.order_date BETWEEN '1997-01-01' AND '1997-12-31'
ORDER BY o.order_date;

-- ============================================
-- EJEMPLO 5: JOIN con alias y agregaciones
-- ============================================
SELECT 
  c.company_name AS customer_name,
  COUNT(o.order_id) AS total_orders,
  SUM(od.quantity * od.unit_price) AS total_spent
FROM customers c
  LEFT JOIN orders o ON c.customer_id = o.customer_id
  LEFT JOIN order_details od ON o.order_id = od.order_id
GROUP BY c.company_name
HAVING COUNT(o.order_id) > 0
ORDER BY total_spent DESC;

-- ============================================
-- EJEMPLO 6: CREATE TABLE con FOREIGN KEY (forma correcta)
-- ============================================
CREATE TABLE IF NOT EXISTS example_orders (
  order_id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL,
  order_date DATE NOT NULL,
  CONSTRAINT fk_customer 
    FOREIGN KEY (customer_id) 
    REFERENCES customers(customer_id) 
    ON DELETE RESTRICT
    ON UPDATE CASCADE
);

-- ============================================
-- NOTAS IMPORTANTES:
-- ============================================
-- 1. Cada JOIN debe tener su palabra clave: INNER JOIN, LEFT JOIN, RIGHT JOIN, FULL JOIN
-- 2. La palabra ON siempre viene después de JOIN
-- 3. La condición después de ON debe ser: tabla1.columna = tabla2.columna
-- 4. Las comas van entre columnas en SELECT, no entre JOINs
-- 5. Si usas alias de tabla (como 'o' para orders), asegúrate de definirlos después de FROM o JOIN


