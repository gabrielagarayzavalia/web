// Ejemplo de uso de la conexión a la base de datos

import { query, getClient } from './db';

// Ejemplo 1: Consulta simple
export async function getUsers() {
  try {
    const result = await query('SELECT * FROM users');
    return result.rows;
  } catch (error) {
    console.error('Error fetching users:', error);
    throw error;
  }
}

// Ejemplo 2: Consulta con parámetros
export async function getUserById(id: number) {
  try {
    const result = await query('SELECT * FROM users WHERE id = $1', [id]);
    return result.rows[0];
  } catch (error) {
    console.error('Error fetching user:', error);
    throw error;
  }
}

// Ejemplo 3: Transacción
export async function createUserWithTransaction(name: string, email: string) {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'INSERT INTO users (name, email) VALUES ($1, $2) RETURNING *',
      [name, email]
    );
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}


