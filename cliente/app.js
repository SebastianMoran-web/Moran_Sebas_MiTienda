const SUPABASE_URL = "https://heogcnmodsksitiifkzk.supabase.co";
const SUPABASE_KEY = "sb_publishable_UgOCJ7g6RyWjNrazmvaFtg_qV_AXblV";

const HEADERS_SUPABASE = {
    "apikey": SUPABASE_KEY,
    "Content-Type": "application/json",
    "Prefer": "return=representation"
};

let categorias = [];
let productos = [];
let clientes = [];
let clienteActual = null;
let carritoActualId = null;
let itemsCarritoActual = []; // [{ producto_id, cantidad }]
let categoriaSeleccionada = "todos";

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

// Iniciar aplicación
document.addEventListener("DOMContentLoaded", async () => {
    iniciarCarrusel();
    configurarBotonesNavegacion();

    await cargarCatalogoDesdeSupabase();
    await cargarClientesDesdeSupabase();

    document.addEventListener("click", (e) => {
        if (e.target.closest("button")) {
            alertaStock.classList.add("oculto");
        }
    });
});

// --- NAVEGACIÓN ---
function configurarBotonesNavegacion() {
    document.getElementById("btn-logo-inicio").addEventListener("click", () => {
        seleccionarGenero("todos", "todos");
        window.scrollTo({ top: 0, behavior: "smooth" });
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

// --- CARRUSEL DEL HERO ---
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

// --- CONTROL DE AVISOS Y ERRORES HTTP ---
function mostrarAviso(mensaje) {
    // Evitar duplicar exactamente el mismo aviso rojo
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

// Función auxiliar para peticiones GET con control de red y códigos HTTP (401, 403...)
async function fetchSupabase(endpoint) {
    let respuesta;
    try {
        respuesta = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, {
            method: "GET",
            headers: HEADERS_SUPABASE
        });
    } catch (errorRed) {
        // Falla DNS / URL mal escrita / sin internet
        throw new Error("No hay conexión");
    }

    if (!respuesta.ok) {
        throw new Error(`HTTP_${respuesta.status}`);
    }

    return await respuesta.json();
}

// --- 1. CARGAR CATEGORÍAS Y PRODUCTOS DESDE SUPABASE ---
async function cargarCatalogoDesdeSupabase() {
    try {
        categorias = await fetchSupabase("categorias?select=*&order=id.asc");
        productos = await fetchSupabase("productos?select=*&order=id.asc");

        pintarSecciones();
        pintarProductosAleatoriosInicio();
        pintarProductos();
    } catch (error) {
        if (error.message === "No hay conexión") {
            mostrarAviso("No hay conexión");
        } else if (error.message === "HTTP_401") {
            mostrarAviso("No se ha podido conectar con la tienda (401).");
        } else {
            mostrarAviso(`Error al cargar el catálogo (${error.message.replace("HTTP_", "")}).`);
        }
    }
}

// --- 2. CARGAR CLIENTES DESDE SUPABASE ---
async function cargarClientesDesdeSupabase() {
    try {
        clientes = await fetchSupabase("clientes?select=*&order=id.asc");

        pintarSelectorClientes();
        if (clientes.length > 0) {
            clienteActual = clientes[0];
            await cargarCarritoDeCliente(clienteActual.id);
        }
    } catch (error) {
        selectCliente.innerHTML = `<option value="">Sin clientes</option>`;
        if (error.message === "No hay conexión") {
            mostrarAviso("No hay conexión");
        } else if (error.message === "HTTP_401") {
            mostrarAviso("No se ha podido conectar con la tienda (401).");
        } else {
            // Caso de quitar el GRANT a clientes (403 Forbidden / 42501)
            mostrarAviso("No se han podido cargar los clientes (sin permisos).");
        }
    }
}

// --- 3. CARGAR O CREAR EL CARRITO DEL CLIENTE EN SUPABASE ---
async function cargarCarritoDeCliente(clienteId) {
    try {
        // Buscar si el cliente tiene un carrito pendiente
        const carritos = await fetchSupabase(
            `carritos?cliente_id=eq.${clienteId}&estado=eq.pendiente&select=*`
        );

        if (carritos.length > 0) {
            carritoActualId = carritos[0].id;
            // Traer sus líneas de carrito_productos
            itemsCarritoActual = await fetchSupabase(
                `carrito_productos?carrito_id=eq.${carritoActualId}&select=producto_id,cantidad`
            );
        } else {
            // Si no tiene carrito pendiente, le creamos uno nuevo en Supabase
            const respCrear = await fetch(`${SUPABASE_URL}/rest/v1/carritos`, {
                method: "POST",
                headers: HEADERS_SUPABASE,
                body: JSON.stringify({ cliente_id: clienteId, estado: "pendiente" })
            });
            if (!respCrear.ok) throw new Error(`HTTP_${respCrear.status}`);
            const nuevoCarrito = await respCrear.json();
            carritoActualId = nuevoCarrito[0].id;
            itemsCarritoActual = [];
        }

        pintarCarrito();
    } catch (error) {
        itemsCarritoActual = [];
        pintarCarrito();
        mostrarAviso("No se pudo sincronizar el carrito con la base de datos.");
    }
}

// --- SECCIONES Y TARJETAS ---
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

function pintarProductosAleatoriosInicio() {
    gridAleatorios.innerHTML = "";
    if (productos.length === 0) {
        gridAleatorios.innerHTML = `<p class="carrito-vacio">No hay productos</p>`;
        return;
    }
    const seleccionados = barajarArray(productos).slice(0, 5);
    seleccionados.forEach(prod => gridAleatorios.appendChild(crearTarjetaProducto(prod)));
}

function pintarProductos() {
    gridProductos.innerHTML = "";

    const filtrados = categoriaSeleccionada === "todos"
        ? productos
        : productos.filter(p => p.categoria_id === Number(categoriaSeleccionada));

    infoResultados.textContent = `${filtrados.length} ${filtrados.length === 1 ? "vinilo disponible" : "vinilos en esta sección"}`;

    // Caso controlado: Lista vacía (ej. si quitas la política RLS de productos)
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

    const card = document.createElement("article");
    card.className = "tarjeta-producto";
    card.style.backgroundImage = `url('${fotoFondo}')`;

    card.innerHTML = `
        <div class="tarjeta-overlay">
            <span class="tarjeta-etiqueta-genero">${nombreGenero}</span>
            <h3>${prod.nombre}</h3>
            <p>${prod.descripcion || ""}</p>
            <div class="tarjeta-pie">
                <span class="precio">${formatearEuro(Number(prod.precio))}</span>
                ${agotado
                    ? `<span class="texto-agotado">Agotado</span>`
                    : `<button class="btn-anadir">Añadir</button>`
                }
            </div>
        </div>
    `;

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
            await cargarCarritoDeCliente(clienteActual.id);
        }
    });
}

// --- OPERACIONES DE ESCRITURA EN SUPABASE (POST / PATCH / DELETE) ---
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
            // Actualizar cantidad en carrito_productos (PATCH)
            const nuevaCant = cantidadActual + 1;
            const resp = await fetch(
                `${SUPABASE_URL}/rest/v1/carrito_productos?carrito_id=eq.${carritoActualId}&producto_id=eq.${productoId}`,
                {
                    method: "PATCH",
                    headers: HEADERS_SUPABASE,
                    body: JSON.stringify({ cantidad: nuevaCant })
                }
            );
            if (!resp.ok) throw new Error();
            itemExistente.cantidad = nuevaCant;
        } else {
            // Insertar nueva fila en carrito_productos (POST)
            const resp = await fetch(`${SUPABASE_URL}/rest/v1/carrito_productos`, {
                method: "POST",
                headers: HEADERS_SUPABASE,
                body: JSON.stringify({
                    carrito_id: carritoActualId,
                    producto_id: productoId,
                    cantidad: 1
                })
            });
            if (!resp.ok) throw new Error();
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
            const resp = await fetch(
                `${SUPABASE_URL}/rest/v1/carrito_productos?carrito_id=eq.${carritoActualId}&producto_id=eq.${productoId}`,
                {
                    method: "PATCH",
                    headers: HEADERS_SUPABASE,
                    body: JSON.stringify({ cantidad: nuevaCantidad })
                }
            );
            if (!resp.ok) throw new Error();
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
        const resp = await fetch(
            `${SUPABASE_URL}/rest/v1/carrito_productos?carrito_id=eq.${carritoActualId}&producto_id=eq.${productoId}`,
            {
                method: "DELETE",
                headers: HEADERS_SUPABASE
            }
        );
        if (!resp.ok) throw new Error();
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

// Al confirmar compra, borra las líneas de carrito_productos en Supabase
btnComprar.addEventListener("click", async () => {
    if (!clienteActual || !carritoActualId || itemsCarritoActual.length === 0) return;

    try {
        const resp = await fetch(
            `${SUPABASE_URL}/rest/v1/carrito_productos?carrito_id=eq.${carritoActualId}`,
            {
                method: "DELETE",
                headers: HEADERS_SUPABASE
            }
        );
        if (!resp.ok) throw new Error();

        alert(`Compra realizada por ${clienteActual.nombre} (${totalCarrito.textContent})`);
        itemsCarritoActual = [];
        pintarCarrito();
    } catch (error) {
        mostrarAvisoStock("No se pudo procesar la compra en Supabase.");
    }
});

function formatearEuro(numero) {
    return numero.toFixed(2).replace(".", ",") + " €";
}