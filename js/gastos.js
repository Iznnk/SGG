// ==========================================
// SGG - Lógica de Movimientos, API Externa y Chart.js
// ==========================================

async function guardarGastoSQL(event) {
    event.preventDefault();
    await inicializarBaseDeDatos();

    const monto = parseFloat(document.getElementById("montoGasto").value);
    const fecha = document.getElementById("fechaGasto").value;
    const categoria = document.getElementById("categoriaGasto").value;
    const tipo_movimiento = document.getElementById("tipoMovimiento").value;
    const descripcion = document.getElementById("descGasto").value;
    const fileInput = document.getElementById("comprobanteGasto");

    let urlComprobante = null;
    if (fileInput && fileInput.files.length > 0) {
        try {
            const formData = new FormData();
            formData.append("image", fileInput.files[0]);
            
            const response = await fetch("https://api.imgbb.com/1/upload?key=904245648425d2b70f2b34a60155b461", {
                method: "POST",
                body: formData
            });
            const result = await response.json();
            if (result && result.success) {
                urlComprobante = result.data.url;
            }
        } catch (error) {
            console.warn("Falla de red en API de imágenes. Aplicando resiliencia (url = NULL):", error);
            urlComprobante = null;
        }
    }

    const stmt = db.prepare(`
        INSERT INTO movimientos (monto, fecha, categoria, tipo_movimiento, descripcion, url_comprobante, activo)
        VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    stmt.run([monto, fecha, categoria, tipo_movimiento, descripcion, urlComprobante]);
    stmt.free();

    await guardarBaseEnOPFS();
    alert("¡Movimiento registrado con éxito!");
    document.getElementById("formGasto").reset();
    cargarHistorialYGraficos();
}

async function cargarHistorialYGraficos() {
    const movimientos = await obtenerMovimientosActivos();
    const tbody = document.getElementById("cuerpoTablaGastos");
    if (!tbody) return;

    tbody.innerHTML = "";
    if (movimientos.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:10px;">No hay movimientos activos registrados.</td></tr>`;
    } else {
        movimientos.forEach(m => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td style="padding:8px; border:1px solid #ddd;">${m.fecha}</td>
                <td style="padding:8px; border:1px solid #ddd;">${m.categoria}</td>
                <td style="padding:8px; border:1px solid #ddd;">${m.tipo_movimiento}</td>
                <td style="padding:8px; border:1px solid #ddd;">${m.descripcion || '-'}</td>
                <td style="padding:8px; border:1px solid #ddd;">$${m.monto.toFixed(2)}</td>
                <td style="padding:8px; border:1px solid #ddd;">${m.url_comprobante ? `<a href="${m.url_comprobante}" target="_blank">Ver</a>` : 'Sin adjunto'}</td>
                <td style="padding:8px; border:1px solid #ddd;"><button onclick="borrarMovimientoLogico(${m.id})" style="background:#e74c3c; color:white; border:none; padding:5px 10px; border-radius:3px; cursor:pointer;">Eliminar</button></td>
            `;
            tbody.appendChild(tr);
        });
    }

    renderizarGraficosChartJS();
}

async function renderizarGraficosChartJS() {
    await inicializarBaseDeDatos();

    const queryDona = db.exec(`
        SELECT categoria, SUM(monto) as total 
        FROM movimientos 
        WHERE tipo_movimiento = 'egreso' AND activo = 1 
        GROUP BY categoria
    `);

    let cats = [];
    let vals = [];
    if (queryDona.length > 0) {
        cats = queryDona[0].values.map(r => r[0]);
        vals = queryDona[0].values.map(r => r[1]);
    }

    const ctxPie = document.getElementById('chartCategoria');
    if (ctxPie) {
        if (window.myPieChart) window.myPieChart.destroy();
        window.myPieChart = new Chart(ctxPie.getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: cats,
                datasets: [{
                    data: vals,
                    backgroundColor: ['#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40']
                }]
            }
        });
    }

    const queryBar = db.exec(`
        SELECT tipo_movimiento, SUM(monto) as total 
        FROM movimientos 
        WHERE activo = 1 
        GROUP BY tipo_movimiento
    `);

    let totalIng = 0;
    let totalEgr = 0;
    if (queryBar.length > 0) {
        queryBar[0].values.forEach(r => {
            if (r[0] === 'ingreso') totalIng = r[1];
            if (r[0] === 'egreso') totalEgr = r[1];
        });
    }

    const ctxBar = document.getElementById('chartBalance');
    if (ctxBar) {
        if (window.myBarChart) window.myBarChart.destroy();
        window.myBarChart = new Chart(ctxBar.getContext('2d'), {
            type: 'bar',
            data: {
                labels: ['Ingresos', 'Egresos'],
                datasets: [{
                    label: 'Total ($)',
                    data: [totalIng, totalEgr],
                    backgroundColor: ['#2ecc71', '#e74c3c']
                }]
            }
        });
    }
}

window.addEventListener('DOMContentLoaded', async () => {
    await inicializarBaseDeDatos();
    if (document.getElementById("cuerpoTablaGastos")) {
        cargarHistorialYGraficos();
    }
});
