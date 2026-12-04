ALTER TABLE carritos 
ADD COLUMN IF NOT EXISTS fecha_compra TIMESTAMPTZ;

ALTER TABLE productos 
ADD COLUMN IF NOT EXISTS imagen TEXT;

CREATE TABLE IF NOT EXISTS valoraciones (
    id SERIAL PRIMARY KEY,
    cliente_id INT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    producto_id INT NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
    puntuacion INT NOT NULL CHECK (puntuacion >= 1 AND puntuacion <= 5),
    fecha TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (cliente_id, producto_id)
);

GRANT SELECT, INSERT, UPDATE ON TABLE valoraciones TO anon;
GRANT USAGE, SELECT ON SEQUENCE valoraciones_id_seq TO anon;
GRANT UPDATE ON TABLE carritos TO anon;
GRANT UPDATE ON TABLE productos TO anon;

ALTER TABLE valoraciones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Lectura publica valoraciones"
ON valoraciones FOR SELECT
TO anon
USING (true);

CREATE POLICY "Insertar valoraciones anon"
ON valoraciones FOR INSERT
TO anon
WITH CHECK (true);

CREATE POLICY "Actualizar valoraciones anon"
ON valoraciones FOR UPDATE
TO anon
USING (true)
WITH CHECK (true);

CREATE POLICY "Actualizar stock productos anon"
ON productos FOR UPDATE
TO anon
USING (true)
WITH CHECK (true);