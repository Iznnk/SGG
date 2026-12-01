// ==========================================
// SGG - Motor SQLite (Wasm) sobre OPFS
// ==========================================

let db = null;
const DB_NAME = "sgg_database.sqlite";

async function inicializarBaseDeDatos() {
    if (db) return db;
    try {
        const SQL = await initSqlJs({
            locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/${file}`
        });

        const root = await navigator.storage.getDirectory();
        try {
            const fileHandle = await root.getFileHandle(DB_NAME, { create: false });
            const file = await fileHandle.getFile();
            const arrayBuffer = await file.arrayBuffer();
            db = new SQL.Database(new Uint8Array(arrayBuffer));
            console.log("Base de datos SQLite cargada desde OPFS exitosamente.");
        } catch (err) {
            console.log("No se encontró base de datos previa en OPFS. Creando nueva...");
            db = new SQL.Database();
            crearEsquemaTablas();
        }
        return db;
    } catch (error) {
        console.error("Error crítico al inicializar SQLite/OPFS:", error);
        throw error;
    }
}

function crearEsquemaTablas() {
    db.run(`
        CREATE TABLE IF NOT EXISTS movimientos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            monto REAL NOT NULL,
            fecha TEXT NOT NULL,
            categoria TEXT NOT NULL,
            tipo_movimiento TEXT NOT NULL,
            descripcion TEXT,
            url_comprobante TEXT,
            activo INTEGER DEFAULT 1
        );
    `);
    guardarBaseEnOPFS();
}

async function guardarBaseEnOPFS() {
    if (!db) return;
    const data = db.export();
    const root = await navigator.storage.getDirectory();
    const fileHandle = await root.getFileHandle(DB_NAME, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(data);
    await writable.close();
}

async function obtenerMovimientosActivos() {
    await inicializarBaseDeDatos();
    const res = db.exec("SELECT * FROM movimientos WHERE activo = 1 ORDER BY fecha DESC");
    if (res.length === 0) return [];
    
    const columns = res[0].columns;
    return res[0].values.map(row => {
        let obj = {};
        columns.forEach((col, index) => obj[col] = row[index]);
        return obj;
    });
}

// Borrado Lógico estricto (Prohibido DELETE físico en la BD)
async function borrarMovimientoLogico(id) {
    if (!confirm("¿Confirma la desactivación de este registro?")) return;
    await inicializarBaseDeDatos();
    db.run("UPDATE movimientos SET activo = 0 WHERE id = ?", [id]);
    await guardarBaseEnOPFS();
    if (typeof cargarHistorialYGraficos === "function") {
        cargarHistorialYGraficos();
    }
}
