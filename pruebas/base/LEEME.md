# Pruebas de la base (nómina)

Prueban las reglas de `sql-v20-nomina.sql` en un PostgreSQL local, nunca en Supabase.
Usan solo datos inventados.

1. Crear una base vacía `vital` y cargar, en orden:
   `stub-supabase.sql` (imita roles, auth y storage de Supabase),
   `base-pruebas.sql` (estructura de producción con datos inventados; está en la carpeta respaldo-vital),
   `sql-v18-estados-e-invitaciones.sql`, `sql-v19-especie-en-hoy.sql`, `sql-v20-nomina.sql` y `prep_nomina.sql`.
2. Correr `python3 bd_nomina.py vital`. Cada prueba corre en una transacción que se deshace al final.
