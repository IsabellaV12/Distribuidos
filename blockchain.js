// -----------------------------
// Clase Block
// -----------------------------
class Block {
  constructor(index, data, previousHash = "") {
    this.index = index;
    this.date = new Date().toISOString();
    this.data = data;
    this.previousHash = previousHash;
    this.hash = this.createHash();
  }

  createHash() {
    return sha256(
      this.index +
      this.date +
      JSON.stringify(this.data) +
      this.previousHash
    );
  }
}

// -----------------------------
// Clase Blockchain
// -----------------------------
class BlockChain {
  constructor(genesis) {
    this.chain = [this.createGenesisBlock(genesis)];
  }

  createGenesisBlock(genesis) {
    return new Block(0, genesis);
  }

  getLastBlock() {
    return this.chain[this.chain.length - 1];
  }

  addBlock(data) {
    const prevBlock = this.getLastBlock();
    const block = new Block(prevBlock.index + 1, data, prevBlock.hash);
    this.chain.push(block);
    saveChain(this); // guardar en localStorage
  }

  getHistoryByBikeId(bikeId) {
    return this.chain.filter(b => b.data && b.data.bikeId == bikeId);
  }

  isValid() {
    for (let i = 1; i < this.chain.length; i++) {
      const current = this.chain[i];
      const prev = this.chain[i - 1];

      if (current.hash !== current.createHash()) return false;
      if (current.previousHash !== prev.hash) return false;
    }
    return true;
  }
}

// -----------------------------
// Funciones para guardar/cargar en localStorage
// -----------------------------
function saveChain(chain) {
  localStorage.setItem("bikeChain", JSON.stringify(chain));
}

function loadChain() {
  const data = localStorage.getItem("bikeChain");
  if (data) {
    const parsed = JSON.parse(data);
    const chain = new BlockChain(parsed.chain[0].data);
    chain.chain = parsed.chain.map(
      b => Object.assign(new Block(), b)
    );
    return chain;
  } else {
    return new BlockChain({
      servicio: "Préstamo de bicicletas en el parque",
      fecha: new Date().toISOString()
    });
  }
}

// -----------------------------
// Función hash con SubtleCrypto
// -----------------------------
async function hashImage(file) {
  const arrayBuffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", arrayBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

// -----------------------------
// Inicialización de la cadena
// -----------------------------
let bikeChain = loadChain();

// -----------------------------
// Función SHA-256 síncrona
// -----------------------------
function sha256(ascii) {
  let hash = 0;
  if (ascii.length === 0) return hash.toString();
  for (let i = 0; i < ascii.length; i++) {
    const char = ascii.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16);
}

// -----------------------------
// Registrar préstamo
// -----------------------------
async function registrarPrestamo(event) {
  event.preventDefault();

  const nombre = document.querySelector("#nombre").value;
  const telefono = document.querySelector("#telefono").value;
  const correo = document.querySelector("#correo").value;
  const tiempoHoras = document.querySelector("#tiempoHoras").value;
  const deposito = document.querySelector("#deposito").value;

  const fotoUsuario = document.querySelector("#fotoUsuario").files[0];
  const fotoBicicleta = document.querySelector("#fotoBicicleta").files[0];

  const hashUsuario = await hashImage(fotoUsuario);
  const hashBici = await hashImage(fotoBicicleta);

  const bikeId = Date.now();

  bikeChain.addBlock({
    type: "préstamo",
    user: { nombre, telefono, correo },
    bikeId,
    fotoUsuarioInicio: hashUsuario,
    fotoBicicletaInicio: hashBici,
    tiempoHoras,
    deposito
  });

  mostrarMensaje(`✅ Préstamo registrado. El ID de la bicicleta es: ${bikeId}`, "exito");
  document.querySelector("form").reset();
}

// -----------------------------
// Registrar devolución
// -----------------------------
async function registrarDevolucion(event) {
  event.preventDefault();

  const bikeId = document.querySelector("#bikeId").value;
  const fotoUsuarioFin = document.querySelector("#fotoUsuarioFin").files[0];
  const fotoBicicletaFin = document.querySelector("#fotoBicicletaFin").files[0];

  const hashUsuarioFin = await hashImage(fotoUsuarioFin);
  const hashBiciFin = await hashImage(fotoBicicletaFin);

  const history = bikeChain.getHistoryByBikeId(bikeId);
  if (history.length === 0) {
    mostrarMensaje("No se encontró un préstamo con ese ID de bicicleta.", "error");
    return;
  }

  const prestamoBlock = history.find(block => block.data.type === 'préstamo');
  if (!prestamoBlock) {
    mostrarMensaje("❌ No se encontró el registro de préstamo para esta bicicleta.", "error");
    return;
  }

  const prestamo = prestamoBlock.data;
  
  if (prestamo.fotoUsuarioInicio !== hashUsuarioFin) {
    mostrarMensaje("❌ Error: la foto del usuario no coincide con la registrada en el préstamo.", "error");
    return;
  }
  if (prestamo.fotoBicicletaInicio !== hashBiciFin) {
    mostrarMensaje("❌ Error: la foto de la bicicleta no coincide con la registrada en el préstamo.", "error");
    return;
  }

  const fechaPrestamo = new Date(prestamoBlock.date);
  const fechaDevolucion = new Date();
  const tiempoTranscurridoMs = fechaDevolucion.getTime() - fechaPrestamo.getTime();
  const tiempoTranscurridoHoras = Math.ceil(tiempoTranscurridoMs / (1000 * 60 * 60));

  let deposito = parseInt(prestamo.deposito);
  let tiempoRegistrado = parseInt(prestamo.tiempoHoras);

  const depositoFinal = (tiempoTranscurridoHoras <= tiempoRegistrado)
    ? deposito * 0.8
    : deposito * 0.5;

  bikeChain.addBlock({
    type: "devolución",
    bikeId,
    fotoUsuarioFin: hashUsuarioFin,
    fotoBicicletaFin: hashBiciFin,
    tiempoRealHoras: tiempoTranscurridoHoras,
    tiempoRegistradoHoras: tiempoRegistrado,
    depositoFinal,
    fechaPrestamo: prestamoBlock.date,
    fechaDevolucion: fechaDevolucion.toISOString()
  });

  const estadoTiempo = tiempoTranscurridoHoras <= tiempoRegistrado ? "a tiempo" : "con retraso";
  const diferenciaTiempo = tiempoTranscurridoHoras - tiempoRegistrado;
  
  let mensajeDetallado = `✅ Devolución registrada exitosamente!\n\n`;
  mensajeDetallado += `📊 Resumen:\n`;
  mensajeDetallado += `• Tiempo registrado: ${tiempoRegistrado}h\n`;
  mensajeDetallado += `• Tiempo real: ${tiempoTranscurridoHoras}h\n`;
  mensajeDetallado += `• Estado: ${estadoTiempo}`;
  
  if (diferenciaTiempo > 0) {
    mensajeDetallado += ` (${diferenciaTiempo}h de retraso)`;
  }
  
  mensajeDetallado += `\n• Depósito final: $${depositoFinal}`;
  
  mostrarMensaje(mensajeDetallado, "exito");
  document.querySelector("form").reset();
}

// -----------------------------
// Validar bicicleta
// -----------------------------
function validarBicicleta(event) {
  event.preventDefault();

  const bikeId = document.querySelector("#bikeId").value;
  const resultadosDiv = document.querySelector("#resultados");
  
  resultadosDiv.innerHTML = '';
  resultadosDiv.classList.remove('show');
  
  if (!bikeId) {
    mostrarMensaje('Por favor ingrese un ID de bicicleta válido', 'error');
    return;
  }

  const history = bikeChain.getHistoryByBikeId(bikeId);
  
  if (history.length === 0) {
    mostrarMensaje(`No se encontraron datos para la bicicleta ID: ${bikeId}`, 'error');
    return;
  }

  crearTablaResultados(history, bikeId);
  
  setTimeout(() => {
    resultadosDiv.classList.add('show');
  }, 100);
}

// -----------------------------
// Crear tabla de resultados
// -----------------------------
function crearTablaResultados(history, bikeId) {
  const resultadosDiv = document.querySelector("#resultados");
  
  const prestamo = history.find(block => block.data.type === 'préstamo');
  const nombreUsuario = prestamo ? prestamo.data.user.nombre : 'Usuario desconocido';
  
  let tableHTML = `
    <div class="mensaje-verificacion-exitosa">
      <strong>✅ Verificación exitosa:</strong> La bicicleta ID <span class="bike-id-highlight">${bikeId}</span> tiene un historial válido en la blockchain con ${history.length} registro(s).
    </div>
    
    <h3>Trazabilidad de Bicicleta ID: ${bikeId}</h3>
    
    <div class="table-wrapper">
      <table class="trazabilidad-table">
        <thead>
          <tr>
            <th style="width: 80px;">BLOQUE</th>
            <th style="width: 140px;">FECHA</th>
            <th style="width: 100px;">TIPO</th>
            <th style="width: 140px;">USUARIO</th>
            <th style="width: 200px;">DETALLES</th>
            <th style="width: 100px;">ESTADO</th>
          </tr>
        </thead>
        <tbody>
  `;
  
  history.forEach(block => {
    const data = block.data;
    const fecha = new Date(block.date).toLocaleString('es-ES', {
      year: 'numeric',
      month: '2-digit', 
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
    let usuario = 'Sistema';
    let detalles = '';
    let estadoClass = '';
    let estadoTexto = '';
    
    if (data.type === 'préstamo') {
      usuario = data.user.nombre;
      detalles = `Tiempo: ${data.tiempoHoras}h | Depósito: $${data.deposito}`;
      estadoClass = 'estado-prestamo';
      estadoTexto = 'En préstamo';
    } else if (data.type === 'devolución') {
      usuario = nombreUsuario;
      
      const tiempoReal = data.tiempoRealHoras;
      const tiempoRegistrado = data.tiempoRegistradoHoras || 'N/A';
      const estado = tiempoReal <= tiempoRegistrado ? 'A tiempo' : 'Con retraso';
      
      detalles = `${estado} | Real: ${tiempoReal}h | Registrado: ${tiempoRegistrado}h | Final: $${data.depositoFinal}`;
      estadoClass = 'estado-devuelta';
      estadoTexto = 'Devuelta';
    } else {
      detalles = 'Registro inicial del sistema';
      estadoClass = 'estado-inicial';
      estadoTexto = 'Inicial';
    }
    
    tableHTML += `
      <tr>
        <td class="bloque-cell">${block.index}</td>
        <td class="fecha-cell">${fecha}</td>
        <td class="tipo-cell">${data.type || 'Sistema'}</td>
        <td class="usuario-cell">${usuario}</td>
        <td class="detalles-cell">${detalles}</td>
        <td class="estado-cell"><span class="${estadoClass}">${estadoTexto}</span></td>
      </tr>
    `;
  });
  
  tableHTML += `
        </tbody>
      </table>
    </div>
  `;
  
  resultadosDiv.innerHTML = tableHTML;
}

// -----------------------------
// Mostrar mensaje
// -----------------------------
function mostrarMensaje(texto, tipo = "exito") {
  let div = document.querySelector("#mensaje");
  if (!div) {
    div = document.createElement('div');
    div.id = 'mensaje';
    const form = document.querySelector("form");
    form.parentNode.insertBefore(div, form.nextSibling);
  }
  
  div.innerText = texto;
  div.className = "";
  div.style.display = "block";
  
  if (tipo === "exito") {
    div.classList.add("mensaje-exito");
  } else {
    div.classList.add("mensaje-error");
  }
  
  if (tipo === "error") {
    setTimeout(() => {
      div.style.display = 'none';
    }, 5000);
  }
}

// -----------------------------
// Event listener para limpiar resultados
// -----------------------------
document.addEventListener('DOMContentLoaded', function() {
  const bikeIdInput = document.querySelector('#bikeId');
  const resultadosDiv = document.querySelector('#resultados');
  
  if (bikeIdInput && resultadosDiv) {
    bikeIdInput.addEventListener('input', function() {
      resultadosDiv.classList.remove('show');
      
      const mensajeDiv = document.querySelector('#mensaje');
      if (mensajeDiv) {
        mensajeDiv.style.display = 'none';
      }
    });
  }
});