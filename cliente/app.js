const SUPABASE_URL = "https://heogcnmodsksitiifkzk.supabase.co";
const SUPABASE_KEY = "sb_publishable_UgOCJ7g6RyWjNrazmvaFtg_qV_AXblV";

const HEADERS_SUPABASE = {
    "apikey": SUPABASE_KEY,
    "Content-Type": "application/json",
    "Prefer": "return=representation"
};

// =========================================================
// ESTADO DE LA APLICACIÓN
// =========================================================
let categorias = [];
let productos = [];
let clientes = [];
let valoraciones = [];
let pedidosClienteActual = []; // [{ id, fecha_compra, items: [{ producto_id, cantidad }] }]
let productosCompradosIds = new Set(); // IDs de productos que el cliente actual ha comprado
let clienteActual = null;
let carritoActualId = null;
let itemsCarritoActual = [];
let categoriaSeleccionada = "todos";
let productosAleatoriosCache = [];

// Referencias del DOM
const selectCliente = document.getElementById("select-cliente");
const selectCategoria = document.getElementById("select-categoria");
const infoResultados = document.getElementById("info-resultados");
const contadorCarrito = document.getElementById("contador-carrito");
const zonaAlertas = document.getElementById("zona-alertas");
const alertaStock = document.getElementById("alerta-stock");
const layoutTienda = document.getElementById("layout-tienda");
const gridAleatorios = document.getElementById("grid-aleatorios");
const gridProductos = document.getElementById("grid-productos");
const listaCarrito = document.getElementById("lista-carrito");
const pieCarrito = document.getElementById("pie-carrito");
const totalCarrito = document.getElementById("total-carrito");
const btnComprar = document.getElementById("btn-comprar");
const listaMisPedidos = document.getElementById("lista-mis-pedidos");
const subtituloClientePedidos = document.getElementById("subtitulo-cliente-pedidos");

document.addEventListener("DOMContentLoaded", async () => {
    iniciarCarrusel();
    configurarBotonesNavegacion();

    await cargarCatalogoDesdeSupabase();
    await cargarValoracionesDesdeSupabase();
    await cargarClientesDesdeSupabase();

    document.addEventListener("click", (e) => {
        if (e.target.closest("button") && !e.target.classList.contains("btn-repetir-pedido")) {
            alertaStock.classList.add("oculto");
        }
    });
});

function configurarBotonesNavegacion() {
    document.getElementById("btn-logo-inicio").addEventListener("click", () => {
        seleccionarGenero("todos", "todos");
        window.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.getElementById("btn-ir-pedidos").addEventListener("click", () => {
        document.getElementById("seccion-mis-pedidos").scrollIntoView({ behavior: "smooth" });
    });

    document.getElementById("btn-ver-carrito-header").addEventListener("click", () => {
        layoutTienda.scrollIntoView({ behavior: "smooth" });
    });

    document.querySelectorAll("[data-ir-genero]").forEach(btn => {
        btn.addEventListener("click", () => {
            const generoBuscado = btn.dataset.irGenero;
            const catEncontrada = categorias.find(c => c.nombre.toLowerCase() === generoBuscado);
            if (catEncontrada) {
                seleccionarGenero(String(catEncontrada.id), generoBuscado);
                document.getElementById("seccion-tienda").scrollIntoView({ behavior: "smooth" });
            }
        });
    });
}

function iniciarCarrusel() {
    const slides = document.querySelectorAll(".hero-slide");
    const contenedorPuntos = document.getElementById("carrusel-puntos");
    const btnPrev = document.getElementById("btn-prev");
    const btnNext = document.getElementById("btn-next");
    let indiceActual = 0;
    let intervalo;

    slides.forEach((_, idx) => {
        const punto = document.createElement("button");
        punto.className = `punto-carrusel ${idx === 0 ? "activo" : ""}`;
        punto.addEventListener("click", () => irASlide(idx));
        contenedorPuntos.appendChild(punto);
    });

    const puntos = contenedorPuntos.querySelectorAll(".punto-carrusel");

    function irASlide(nuevoIndice) {
        slides[indiceActual].classList.remove("activo");
        puntos[indiceActual].classList.remove("activo");
        indiceActual = (nuevoIndice + slides.length) % slides.length;
        slides[indiceActual].classList.add("activo");
        puntos[indiceActual].classList.add("activo");
    }

    btnPrev.addEventListener("click", () => {
        irASlide(indiceActual - 1);
        reiniciarAutoplay();
    });

    btnNext.addEventListener("click", () => {
        irASlide(indiceActual + 1);
        reiniciarAutoplay();
    });

    function reiniciarAutoplay() {
        clearInterval(intervalo);
        intervalo = setInterval(() => irASlide(indiceActual + 1), 5000);
    }

    reiniciarAutoplay();
}

function mostrarAviso(mensaje) {
    const existentes = Array.from(zonaAlertas.children).map(el => el.textContent);
    if (existentes.includes(mensaje)) return;

    const div = document.createElement("div");
    div.className = "alerta-error";
    div.textContent = mensaje;
    zonaAlertas.appendChild(div);
}

function mostrarAvisoStock(mensaje) {
    setTimeout(() => {
        alertaStock.textContent = mensaje;
        alertaStock.classList.remove("oculto");
    }, 0);
}

async function fetchSupabase(endpoint, opciones = {}) {
    let respuesta;
    try {
        respuesta = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, {
            method: opciones.method || "GET",
            headers: { ...HEADERS_SUPABASE, ...(opciones.headers || {}) },
            body: opciones.body
        });
    } catch (errorRed) {
        throw new Error("No hay conexión");
    }

    if (!respuesta.ok) {
        throw new Error(`HTTP_${respuesta.status}`);
    }

    if (respuesta.status === 204) return null;
    return await respuesta.json();
}

async function cargarCatalogoDesdeSupabase() {
    try {
        categorias = await fetchSupabase("categorias?select=*&order=id.asc");
        productos = await fetchSupabase("productos?select=*&order=id.asc");
        productosAleatoriosCache = barajarArray(productos).slice(0, 5);

        pintarSecciones();
        repintarTodasLasTarjetas();
    } catch (error) {
        if (error.message === "No hay conexión") {
            mostrarAviso("No hay conexión con la base de datos.");
        } else if (error.message === "HTTP_401") {
            mostrarAviso("No se ha podido conectar con la tienda (401).");
        } else {
            mostrarAviso(`Error al cargar el catálogo (${error.message.replace("HTTP_", "")}).`);
        }
    }
}

async function cargarValoracionesDesdeSupabase() {
    try {
        valoraciones = await fetchSupabase("valoraciones?select=*");
        repintarTodasLasTarjetas();
    } catch (error) {
        valoraciones = [];
    }
}

async function cargarClientesDesdeSupabase() {
    try {
        clientes = await fetchSupabase("clientes?select=*&order=id.asc");
        pintarSelectorClientes();

        if (clientes.length > 0) {
            clienteActual = clientes[0];
            await sincronizarDatosDeCliente(clienteActual.id);
        }
    } catch (error) {
        selectCliente.innerHTML = `<option value="">Sin clientes</option>`;
        if (error.message === "No hay conexión") {
            mostrarAviso("No hay conexión con la base de datos.");
        } else if (error.message === "HTTP_401") {
            mostrarAviso("No se ha podido conectar con la tienda (401).");
        } else {
            mostrarAviso("No se han podido cargar los clientes.");
        }
    }
}

async function sincronizarDatosDeCliente(clienteId) {
    await cargarCarritoDeCliente(clienteId);
    await cargarHistorialPedidos(clienteId);
    repintarTodasLasTarjetas();
}

async function cargarCarritoDeCliente(clienteId) {
    try {
        const carritos = await fetchSupabase(
            `carritos?cliente_id=eq.${clienteId}&estado=eq.pendiente&select=*`
        );

        if (carritos.length > 0) {
            carritoActualId = carritos[0].id;
            itemsCarritoActual = await fetchSupabase(
                `carrito_productos?carrito_id=eq.${carritoActualId}&select=producto_id,cantidad`
            );
        } else {
            const nuevoCarrito = await fetchSupabase("carritos", {
                method: "POST",
                body: JSON.stringify({ cliente_id: clienteId, estado: "pendiente" })
            });
            carritoActualId = nuevoCarrito[0].id;
            itemsCarritoActual = [];
        }

        pintarCarrito();
    } catch (error) {
        itemsCarritoActual = [];
        pintarCarrito();
        mostrarAviso("No se pudo cargar el carrito del cliente.");
    }
}

async function cargarHistorialPedidos(clienteId) {
    subtituloClientePedidos.textContent = clienteActual ? `Cliente: ${clienteActual.nombre}` : "";
    productosCompradosIds.clear();

    try {
        const carritosComprados = await fetchSupabase(
            `carritos?cliente_id=eq.${clienteId}&estado=eq.comprado&select=id,fecha_compra&order=fecha_compra.desc.nullslast,id.desc`
        );

        if (!carritosComprados || carritosComprados.length === 0) {
            pedidosClienteActual = [];
            pintarMisPedidos();
            return;
        }

        const idsCarritos = carritosComprados.map(c => c.id).join(",");
        const lineas = await fetchSupabase(
            `carrito_productos?carrito_id=in.(${idsCarritos})&select=carrito_id,producto_id,cantidad`
        );

        pedidosClienteActual = carritosComprados.map(c => {
            const itemsDelPedido = lineas.filter(l => l.carrito_id === c.id);
            itemsDelPedido.forEach(item => productosCompradosIds.add(item.producto_id));
            return {
                id: c.id,
                fecha_compra: c.fecha_compra,
                items: itemsDelPedido
            };
        });

        pintarMisPedidos();
    } catch (error) {
        listaMisPedidos.innerHTML = `<p class="alerta-error">No se ha podido cargar el historial de pedidos.</p>`;
    }
}

function pintarMisPedidos() {
    listaMisPedidos.innerHTML = "";

    if (pedidosClienteActual.length === 0) {
        listaMisPedidos.innerHTML = `
            <div class="mensaje-sin-pedidos">
                Todavía no has hecho ningún pedido. ¡Explora el catálogo y estrena tu colección!
            </div>
        `;
        return;
    }

    pedidosClienteActual.forEach(pedido => {
        let totalPedido = 0;
        const filasHTML = pedido.items.map(item => {
            const prod = productos.find(p => p.id === item.producto_id);
            const nombreProd = prod ? prod.nombre : `Producto #${item.producto_id}`;
            const precioUnit = prod ? Number(prod.precio) : 0;
            const subtotal = precioUnit * item.cantidad;
            totalPedido += subtotal;

            return `
                <li>
                    <span>${item.cantidad}x ${nombreProd}</span>
                    <strong>${formatearEuro(subtotal)}</strong>
                </li>
            `;
        }).join("");

        const fechaFormateada = formatearFechaHora(pedido.fecha_compra);

        const card = document.createElement("article");
        card.className = "tarjeta-pedido";
        card.innerHTML = `
            <div class="pedido-cabecera">
                <span class="pedido-fecha">${fechaFormateada}</span>
                <span class="pedido-id-badge">Pedido #${pedido.id}</span>
            </div>
            <ul class="pedido-productos">
                ${filasHTML}
            </ul>
            <div class="pedido-pie">
                <span class="pedido-total">Total: ${formatearEuro(totalPedido)}</span>
                <button class="btn-repetir-pedido">Repetir pedido</button>
            </div>
        `;

        card.querySelector(".btn-repetir-pedido").addEventListener("click", () => repetirPedido(pedido));
        listaMisPedidos.appendChild(card);
    });
}

async function repetirPedido(pedido) {
    if (!clienteActual || !carritoActualId) {
        mostrarAvisoStock("No hay un cliente o carrito activo.");
        return;
    }

    let avisosFaltaStock = [];
    let unidadesAnadidas = 0;

    try {
        for (const item of pedido.items) {
            const prod = productos.find(p => p.id === item.producto_id);
            if (!prod) continue;

            const enCarrito = itemsCarritoActual.find(i => i.producto_id === prod.id);
            const cantActualEnCarrito = enCarrito ? enCarrito.cantidad : 0;
            const disponibleParaAnadir = prod.stock - cantActualEnCarrito;

            if (disponibleParaAnadir <= 0) {
                avisosFaltaStock.push(`${prod.nombre} (agotado)`);
                continue;
            }

            const cantidadAMeter = Math.min(item.cantidad, disponibleParaAnadir);
            if (cantidadAMeter < item.cantidad) {
                avisosFaltaStock.push(`${prod.nombre} (solo se pudieron añadir ${cantidadAMeter} de ${item.cantidad})`);
            }

            if (enCarrito) {
                const nuevaCant = cantActualEnCarrito + cantidadAMeter;
                await fetchSupabase(
                    `carrito_productos?carrito_id=eq.${carritoActualId}&producto_id=eq.${prod.id}`,
                    {
                        method: "PATCH",
                        body: JSON.stringify({ cantidad: nuevaCant })
                    }
                );
                enCarrito.cantidad = nuevaCant;
            } else {
                await fetchSupabase("carrito_productos", {
                    method: "POST",
                    body: JSON.stringify({
                        carrito_id: carritoActualId,
                        producto_id: prod.id,
                        cantidad: cantidadAMeter
                    })
                });
                itemsCarritoActual.push({ producto_id: prod.id, cantidad: cantidadAMeter });
            }

            unidadesAnadidas += cantidadAMeter;
        }

        pintarCarrito();
        layoutTienda.scrollIntoView({ behavior: "smooth" });

        if (avisosFaltaStock.length > 0) {
            mostrarAvisoStock(`Stock limitado al repetir pedido: ${avisosFaltaStock.join(" · ")}`);
        } else if (unidadesAnadidas > 0) {
            alertaStock.classList.add("oculto");
        }
    } catch (error) {
        mostrarAviso("No hay conexión: no se pudo repetir el pedido en la base de datos.");
    }
}

async function guardarValoracion(productoId, puntuacion) {
    if (!clienteActual) return;

    try {
        const existente = valoraciones.find(
            v => v.cliente_id === clienteActual.id && v.producto_id === productoId
        );

        if (existente) {
            const res = await fetchSupabase(
                `valoraciones?cliente_id=eq.${clienteActual.id}&producto_id=eq.${productoId}`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ puntuacion })
                }
            );
            existente.puntuacion = res && res[0] ? res[0].puntuacion : puntuacion;
        } else {
            const res = await fetchSupabase("valoraciones", {
                method: "POST",
                body: JSON.stringify({
                    cliente_id: clienteActual.id,
                    producto_id: productoId,
                    puntuacion
                })
            });
            if (res && res[0]) {
                valoraciones.push(res[0]);
            } else {
                valoraciones.push({ cliente_id: clienteActual.id, producto_id: productoId, puntuacion });
            }
        }

        repintarTodasLasTarjetas();
    } catch (error) {
        mostrarAviso("No se pudo guardar tu valoración. Revisa la conexión con la base de datos.");
    }
}

function obtenerResumenValoracion(productoId) {
    const vals = valoraciones.filter(v => v.producto_id === productoId);
    if (vals.length === 0) {
        return { texto: "Sin valoraciones", tiene: false };
    }
    const suma = vals.reduce((acc, v) => acc + Number(v.puntuacion), 0);
    const media = (suma / vals.length).toFixed(1).replace(".", ",");
    return { texto: `★ ${media} (${vals.length})`, tiene: true };
}

function pintarSecciones() {
    selectCategoria.innerHTML = `<option value="todos" data-nombre="todos">Todos los géneros</option>`;

    categorias.forEach(cat => {
        const opt = document.createElement("option");
        opt.value = cat.id;
        opt.dataset.nombre = cat.nombre.toLowerCase();
        opt.textContent = cat.nombre;
        selectCategoria.appendChild(opt);
    });

    selectCategoria.addEventListener("change", (e) => {
        const opcion = e.target.options[e.target.selectedIndex];
        seleccionarGenero(e.target.value, opcion.dataset.nombre);
    });
}

function seleccionarGenero(id, nombreClase) {
    categoriaSeleccionada = id;
    selectCategoria.value = id;
    document.body.className = `fondo-${nombreClase || "todos"}`;
    pintarProductos();
}

function barajarArray(arrayOriginal) {
    const copia = [...arrayOriginal];
    for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
}

function repintarTodasLasTarjetas() {
    pintarProductosAleatoriosInicio();
    pintarProductos();
}

function pintarProductosAleatoriosInicio() {
    gridAleatorios.innerHTML = "";
    if (productosAleatoriosCache.length === 0) {
        gridAleatorios.innerHTML = `<p class="carrito-vacio">No hay productos</p>`;
        return;
    }
    productosAleatoriosCache.forEach(prod => {
        const prodActualizado = productos.find(p => p.id === prod.id) || prod;
        gridAleatorios.appendChild(crearTarjetaProducto(prodActualizado));
    });
}

function pintarProductos() {
    gridProductos.innerHTML = "";

    const filtrados = categoriaSeleccionada === "todos"
        ? productos
        : productos.filter(p => p.categoria_id === Number(categoriaSeleccionada));

    infoResultados.textContent = `${filtrados.length} ${filtrados.length === 1 ? "vinilo disponible" : "vinilos en esta sección"}`;

    if (filtrados.length === 0) {
        gridProductos.innerHTML = `<p class="carrito-vacio" style="font-size: 1.1rem; padding: 1rem;">No hay productos</p>`;
        return;
    }

    filtrados.forEach(prod => gridProductos.appendChild(crearTarjetaProducto(prod)));
}

function crearTarjetaProducto(prod) {
    const imagenesPorCategoria = {
        1: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=600&q=80",
        2: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=600&q=80",
        3: "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?auto=format&fit=crop&w=600&q=80",
        4: "https://images.unsplash.com/photo-1511192336575-5a79af67a629?auto=format&fit=crop&w=600&q=80"
    };

    const agotado = prod.stock <= 0;
    const catObj = categorias.find(c => c.id === prod.categoria_id);
    const nombreGenero = catObj ? catObj.nombre : "Vinilo";
    const fotoFondo = prod.imagen || imagenesPorCategoria[prod.categoria_id] || imagenesPorCategoria[1];

    const resumenVal = obtenerResumenValoracion(prod.id);
    const puedeValorar = clienteActual && productosCompradosIds.has(prod.id);
    const votoCliente = clienteActual
        ? valoraciones.find(v => v.cliente_id === clienteActual.id && v.producto_id === prod.id)
        : null;
    const notaActual = votoCliente ? votoCliente.puntuacion : 0;

    const card = document.createElement("article");
    card.className = "tarjeta-producto";
    card.style.backgroundImage = `url('${fotoFondo}')`;

    let htmlValorar = "";
    if (puedeValorar) {
        const botonesEstrellas = [1, 2, 3, 4, 5].map(num => `
            <button type="button" class="btn-estrella ${num <= notaActual ? "activa" : ""}" data-nota="${num}" title="Puntuar con ${num}">★</button>
        `).join("");

        htmlValorar = `
            <div class="zona-votar">
                <span>${notaActual > 0 ? "Tu nota:" : "Valora tu compra:"}</span>
                <div class="estrellas-interactivas">${botonesEstrellas}</div>
            </div>
        `;
    }

    card.innerHTML = `
        <div class="tarjeta-overlay">
            <div class="tarjeta-top-meta">
                <span class="tarjeta-etiqueta-genero">${nombreGenero}</span>
                <span class="valoracion-badge ${resumenVal.tiene ? "" : "sin-val"}">${resumenVal.texto}</span>
            </div>
            <h3>${prod.nombre}</h3>
            <p>${prod.descripcion || ""}</p>
            ${htmlValorar}
            <div class="tarjeta-pie">
                <span class="precio">${formatearEuro(Number(prod.precio))}</span>
                ${agotado
                    ? `<span class="texto-agotado">Agotado</span>`
                    : `<button class="btn-anadir">Añadir</button>`
                }
            </div>
        </div>
    `;

    if (puedeValorar) {
        card.querySelectorAll(".btn-estrella").forEach(btnEst => {
            btnEst.addEventListener("click", () => {
                const nota = Number(btnEst.dataset.nota);
                guardarValoracion(prod.id, nota);
            });
        });
    }

    if (!agotado) {
        card.querySelector(".btn-anadir").addEventListener("click", () => anadirAlCarrito(prod.id));
    }

    return card;
}

// --- SELECTOR DE CLIENTES ---
function pintarSelectorClientes() {
    selectCliente.innerHTML = "";
    clientes.forEach(cli => {
        const option = document.createElement("option");
        option.value = cli.id;
        option.textContent = cli.nombre;
        selectCliente.appendChild(option);
    });

    selectCliente.addEventListener("change", async (e) => {
        alertaStock.classList.add("oculto");
        const idSeleccionado = Number(e.target.value);
        clienteActual = clientes.find(c => c.id === idSeleccionado) || null;
        if (clienteActual) {
            await sincronizarDatosDeCliente(clienteActual.id);
        }
    });
}

// --- CARRITO Y COMPRA REAL ---
async function anadirAlCarrito(productoId) {
    if (!clienteActual || !carritoActualId) {
        mostrarAvisoStock("No hay un cliente o carrito activo.");
        return;
    }

    const producto = productos.find(p => p.id === productoId);
    if (!producto) return;

    const itemExistente = itemsCarritoActual.find(item => item.producto_id === productoId);
    const cantidadActual = itemExistente ? itemExistente.cantidad : 0;

    if (cantidadActual + 1 > producto.stock) {
        mostrarAvisoStock(`Solo quedan ${producto.stock} unidades`);
        return;
    }

    try {
        if (itemExistente) {
            const nuevaCant = cantidadActual + 1;
            await fetchSupabase(
                `carrito_productos?carrito_id=eq.${carritoActualId}&producto_id=eq.${productoId}`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ cantidad: nuevaCant })
                }
            );
            itemExistente.cantidad = nuevaCant;
        } else {
            await fetchSupabase("carrito_productos", {
                method: "POST",
                body: JSON.stringify({
                    carrito_id: carritoActualId,
                    producto_id: productoId,
                    cantidad: 1
                })
            });
            itemsCarritoActual.push({ producto_id: productoId, cantidad: 1 });
        }

        pintarCarrito();
    } catch (error) {
        mostrarAvisoStock("Error al guardar el producto en Supabase.");
    }
}

async function cambiarCantidad(productoId, delta) {
    if (!clienteActual || !carritoActualId) return;

    const producto = productos.find(p => p.id === productoId);
    const item = itemsCarritoActual.find(i => i.producto_id === productoId);
    if (!item || !producto) return;

    const nuevaCantidad = item.cantidad + delta;

    if (nuevaCantidad > producto.stock) {
        mostrarAvisoStock(`Solo quedan ${producto.stock} unidades`);
        return;
    }

    if (nuevaCantidad <= 0) {
        await eliminarDelCarrito(productoId);
    } else {
        try {
            await fetchSupabase(
                `carrito_productos?carrito_id=eq.${carritoActualId}&producto_id=eq.${productoId}`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ cantidad: nuevaCantidad })
                }
            );
            item.cantidad = nuevaCantidad;
            pintarCarrito();
        } catch (error) {
            mostrarAvisoStock("Error al actualizar la cantidad en Supabase.");
        }
    }
}

async function eliminarDelCarrito(productoId) {
    if (!clienteActual || !carritoActualId) return;

    try {
        await fetchSupabase(
            `carrito_productos?carrito_id=eq.${carritoActualId}&producto_id=eq.${productoId}`,
            { method: "DELETE" }
        );
        itemsCarritoActual = itemsCarritoActual.filter(i => i.producto_id !== productoId);
        pintarCarrito();
    } catch (error) {
        mostrarAvisoStock("Error al eliminar el producto en Supabase.");
    }
}

function pintarCarrito() {
    if (!clienteActual || itemsCarritoActual.length === 0) {
        listaCarrito.innerHTML = `<p class="carrito-vacio">Tu carrito está vacío</p>`;
        pieCarrito.classList.add("oculto");
        contadorCarrito.textContent = "0";
        return;
    }

    listaCarrito.innerHTML = "";
    let totalEuros = 0;
    let totalUnidades = 0;

    itemsCarritoActual.forEach(item => {
        const producto = productos.find(p => p.id === item.producto_id);
        if (!producto) return;

        const subtotal = Number(producto.precio) * item.cantidad;
        totalEuros += subtotal;
        totalUnidades += item.cantidad;

        const fila = document.createElement("div");
        fila.className = "item-carrito";
        fila.innerHTML = `
            <span class="item-nombre">${producto.nombre}</span>
            <div class="controles-cantidad">
                <button class="btn-cant btn-menos">-</button>
                <span>${item.cantidad}</span>
                <button class="btn-cant btn-mas">+</button>
            </div>
            <span>${formatearEuro(subtotal)}</span>
            <button class="btn-eliminar" title="Quitar">×</button>
        `;

        fila.querySelector(".btn-menos").addEventListener("click", () => cambiarCantidad(producto.id, -1));
        fila.querySelector(".btn-mas").addEventListener("click", () => cambiarCantidad(producto.id, 1));
        fila.querySelector(".btn-eliminar").addEventListener("click", () => eliminarDelCarrito(producto.id));

        listaCarrito.appendChild(fila);
    });

    contadorCarrito.textContent = totalUnidades;
    totalCarrito.textContent = formatearEuro(totalEuros);
    pieCarrito.classList.remove("oculto");
}

// Confirmar compra: guarda el carrito como 'comprado' con fecha_compra, descuenta stock y abre un nuevo carrito pendiente
btnComprar.addEventListener("click", async () => {
    if (!clienteActual || !carritoActualId || itemsCarritoActual.length === 0) return;

    try {
        const ahoraISO = new Date().toISOString();

        // 1. Marcar el carrito actual como 'comprado' y guardar fecha y hora exacta
        await fetchSupabase(`carritos?id=eq.${carritoActualId}`, {
            method: "PATCH",
            body: JSON.stringify({
                estado: "comprado",
                fecha_compra: ahoraISO
            })
        });

        // 2. Descontar el stock de cada producto comprado en Supabase
        for (const item of itemsCarritoActual) {
            const prod = productos.find(p => p.id === item.producto_id);
            if (prod) {
                const nuevoStock = Math.max(0, prod.stock - item.cantidad);
                await fetchSupabase(`productos?id=eq.${prod.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({ stock: nuevoStock })
                });
                prod.stock = nuevoStock;
            }
        }

        alert(`Compra realizada por ${clienteActual.nombre} (${totalCarrito.textContent})`);

        // 3. Crear un nuevo carrito pendiente vacío y recargar historial + estrellas
        await sincronizarDatosDeCliente(clienteActual.id);
    } catch (error) {
        mostrarAvisoStock("No se pudo procesar la compra. Revisa la conexión con Supabase.");
    }
});

// --- UTILIDADES ---
function formatearEuro(numero) {
    return numero.toFixed(2).replace(".", ",") + " €";
}

function formatearFechaHora(isoString) {
    if (!isoString) return "Fecha no registrada";
    const fecha = new Date(isoString);
    return fecha.toLocaleDateString("es-ES", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    }) + " · " + fecha.toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit"
    });
}