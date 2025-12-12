import { useState, useEffect } from 'react'
import { db, auth } from './firebaseConfig'
import { collection, addDoc, setDoc, doc, onSnapshot, query, orderBy } from 'firebase/firestore'
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth'
import { jsPDF } from "jspdf"
import './App.css'

function App() {
  const [usuario, setUsuario] = useState(null)
  const [esRegistro, setEsRegistro] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorAuth, setErrorAuth] = useState('')

  // ESTADO DE NAVEGACIÓN (NUEVO)
  const [vistaActual, setVistaActual] = useState('misRifas') // 'misRifas' o 'crear'

  // DATOS PARA CREAR RIFA
  const [nombreRifa, setNombreRifa] = useState('')
  const [costo, setCosto] = useState('')
  const [boletos, setBoletos] = useState(100) 
  const [fechaSorteo, setFechaSorteo] = useState('')
  const [lugarSorteo, setLugarSorteo] = useState('')
  const [premios, setPremios] = useState('')
  
  // ESTADO DE LA APP
  const [listaRifas, setListaRifas] = useState([])
  const [rifaSeleccionada, setRifaSeleccionada] = useState(null) 
  const [boletosVendidos, setBoletosVendidos] = useState({})
  const [verDashboard, setVerDashboard] = useState(false)

  // ESTADO PARA EL MODAL DE VENTA
  const [modalAbierto, setModalAbierto] = useState(false)
  const [numeroAComprar, setNumeroAComprar] = useState(null)
  const [clienteNombre, setClienteNombre] = useState('')
  const [clienteTelefono, setClienteTelefono] = useState('')
  const [clienteEmail, setClienteEmail] = useState('')
  const [metodoPago, setMetodoPago] = useState('Efectivo')

  // ESCUCHAR USUARIO
  useEffect(() => {
    const desuscribirAuth = onAuthStateChanged(auth, (usuarioFirebase) => {
      if (usuarioFirebase) {
        setUsuario(usuarioFirebase)
        cargarRifas()
      } else {
        setUsuario(null)
        setListaRifas([])
        setRifaSeleccionada(null)
      }
    })
    return () => desuscribirAuth()
  }, [])

  // CARGAR RIFAS
  const cargarRifas = () => {
    const q = query(collection(db, "rifas"), orderBy("fechaCreacion", "desc"))
    onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({id: doc.id, ...doc.data()}))
      setListaRifas(docs)
    })
  }

  // CARGAR VENDIDOS
  useEffect(() => {
    if (rifaSeleccionada) {
      setBoletosVendidos({})
      setVerDashboard(false) 
      const q = collection(db, "rifas", rifaSeleccionada.id, "vendidos")
      const desuscribir = onSnapshot(q, (snapshot) => {
        const vendidos = {}
        snapshot.forEach(doc => {
          vendidos[doc.id] = doc.data() 
        })
        setBoletosVendidos(vendidos)
      })
      return () => desuscribir()
    }
  }, [rifaSeleccionada])

  // AUTH
  const manejarAuth = async (e) => {
    e.preventDefault()
    setErrorAuth('')
    try {
      if (esRegistro) await createUserWithEmailAndPassword(auth, email, password)
      else await signInWithEmailAndPassword(auth, email, password)
    } catch (error) { setErrorAuth("Error: " + error.message) }
  }

  // CREAR RIFA
  const crearRifa = async (e) => {
    e.preventDefault()
    try {
      await addDoc(collection(db, "rifas"), {
        nombre: nombreRifa, 
        costo: Number(costo), 
        totalBoletos: Number(boletos),
        fechaSorteo: fechaSorteo,
        lugarSorteo: lugarSorteo,
        premios: premios,
        creador: usuario.email, 
        fechaCreacion: new Date()
      });
      setNombreRifa(''); setCosto(''); setFechaSorteo(''); setLugarSorteo(''); setPremios(''); setBoletos(100);
      alert("✅ Rifa creada exitosamente")
      setVistaActual('misRifas') // Regresar a la lista automáticamente
    } catch (error) { alert("Error: " + error.message) }
  }

  // ABRIR VENTA
  const abrirVenta = (numero) => {
    setNumeroAComprar(numero)
    setClienteNombre('')
    setClienteTelefono('')
    setClienteEmail('')
    setMetodoPago('Efectivo')
    setModalAbierto(true)
  }

  // CONFIRMAR VENTA
  const confirmarVenta = async (e) => {
    e.preventDefault()
    try {
      await setDoc(doc(db, "rifas", rifaSeleccionada.id, "vendidos", String(numeroAComprar)), {
        cliente: clienteNombre,
        telefono: clienteTelefono,
        email: clienteEmail,
        metodoPago: metodoPago,
        fechaVenta: new Date(),
        vendedor: usuario.email
      })

      generarPDF(numeroAComprar, clienteNombre, clienteTelefono)
      enviarWhatsApp(numeroAComprar, clienteNombre, clienteTelefono)
      setModalAbierto(false)
    } catch (error) {
      alert("Error: " + error.message)
    }
  }

  // PDF
  const generarPDF = (num, nom, tel) => {
    const doc = new jsPDF()
    doc.setLineWidth(1); doc.rect(10, 10, 190, 140) 
    doc.setFillColor(41, 98, 255); doc.rect(10, 10, 190, 25, 'F') 
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(22)
    doc.text("COMPROBANTE OFICIAL", 105, 27, null, null, "center")
    
    doc.setTextColor(0, 0, 0); doc.setFontSize(18)
    doc.text(rifaSeleccionada.nombre.toUpperCase(), 105, 50, null, null, "center")

    doc.setFontSize(11); doc.setFont("helvetica", "normal")
    doc.text(`FECHA: ${rifaSeleccionada.fechaSorteo}`, 20, 65)
    doc.text(`LUGAR: ${rifaSeleccionada.lugarSorteo || 'No especificado'}`, 20, 72)
    doc.text(`COSTO: $${rifaSeleccionada.costo}`, 140, 65)

    doc.setDrawColor(220, 53, 69); doc.setLineWidth(2); doc.rect(140, 75, 40, 20) 
    doc.setTextColor(220, 53, 69); doc.setFontSize(30); doc.setFont("courier", "bold")
    doc.text(`#${num}`, 160, 88, null, null, "center")

    doc.setFillColor(240, 240, 240); doc.setDrawColor(200, 200, 200); doc.setLineWidth(0.1); doc.rect(20, 90, 110, 20, 'FD') 
    doc.setTextColor(0, 0, 0); doc.setFontSize(9); doc.setFont("helvetica", "bold"); doc.text("PREMIOS:", 22, 95)
    doc.setFont("helvetica", "normal"); doc.setFontSize(8)
    doc.text(doc.splitTextToSize(rifaSeleccionada.premios.toUpperCase(), 105), 22, 100)

    doc.setFontSize(10)
    doc.text("------------------------------------------------------------------------------------------------------------------", 15, 120)
    doc.setFont("helvetica", "bold"); doc.text("CLIENTE:", 20, 128); doc.setFont("helvetica", "normal"); doc.text(nom, 40, 128)
    doc.setFont("helvetica", "bold"); doc.text("TEL:", 110, 128); doc.setFont("helvetica", "normal"); doc.text(tel, 120, 128)
    doc.setFont("helvetica", "bold"); doc.text("PAGO:", 20, 135); doc.setFont("helvetica", "normal"); doc.text(metodoPago.toUpperCase(), 40, 135)
    doc.setFont("helvetica", "bold"); doc.text("VENDEDOR:", 110, 135); doc.setFont("helvetica", "normal"); doc.text(usuario.email, 135, 135)
    doc.save(`boleto_${num}_${nom}.pdf`)
  }

  const enviarWhatsApp = (num, nom, tel) => {
    const mensaje = `Hola ${nom}, boleto *#${num}*. Rifa: ${rifaSeleccionada.nombre}. Lugar: ${rifaSeleccionada.lugarSorteo}. Fecha: ${rifaSeleccionada.fechaSorteo}.`
    const url = `https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}`
    if(confirm("¿Abrir WhatsApp?")) window.open(url, '_blank')
  }

  // --- LOGICA DASHBOARD ---
  const calcularEstadisticas = () => {
    const ventas = Object.values(boletosVendidos)
    const totalVendidos = ventas.length
    const totalDinero = totalVendidos * rifaSeleccionada.costo
    const porcentaje = ((totalVendidos / rifaSeleccionada.totalBoletos) * 100).toFixed(1)
    
    const porVendedor = {}
    ventas.forEach(v => {
      const vendedor = v.vendedor || 'Desconocido'
      if(!porVendedor[vendedor]) porVendedor[vendedor] = { cantidad: 0, dinero: 0 }
      porVendedor[vendedor].cantidad += 1
      porVendedor[vendedor].dinero += rifaSeleccionada.costo
    })
    const ranking = Object.keys(porVendedor).map(email => ({ email, ...porVendedor[email] })).sort((a,b) => b.dinero - a.dinero) 
    return { totalVendidos, totalDinero, porcentaje, ranking }
  }

  // --- VISTAS ---
  if (!usuario) {
    return (
      <div style={{ maxWidth: '400px', margin: '50px auto', textAlign: 'center', fontFamily: 'Arial' }}>
        <h1 style={{color:'#3b82f6'}}>🔐 MasterRifa</h1>
        <div style={{ background: 'white', padding: '30px', borderRadius: '15px', boxShadow:'0 4px 10px rgba(0,0,0,0.1)' }}>
          <h2>{esRegistro ? 'Crear Cuenta' : 'Iniciar Sesión'}</h2>
          <form onSubmit={manejarAuth}>
            <input type="email" placeholder="Correo" value={email} onChange={e=>setEmail(e.target.value)} style={inputStyle} required/>
            <input type="password" placeholder="Contraseña" value={password} onChange={e=>setPassword(e.target.value)} style={inputStyle} required/>
            <button type="submit" style={btnStyle}>{esRegistro ? 'Registrarme' : 'Entrar'}</button>
          </form>
          <p onClick={()=>setEsRegistro(!esRegistro)} style={{marginTop:'15px', cursor:'pointer', color:'#3b82f6', textDecoration:'underline'}}>
            {esRegistro ? '¿Ya tienes cuenta? Entra aquí' : '¿Eres nuevo? Crea tu cuenta aquí'}
          </p>
        </div>
      </div>
    )
  }

  // VISTA: DENTRO DE UNA RIFA (ESTO NO CAMBIA)
  if (rifaSeleccionada) {
    const stats = calcularEstadisticas()
    const numeros = Array.from({length: rifaSeleccionada.totalBoletos}, (_, i) => i + 1)

    return (
      <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto', fontFamily: 'Arial' }}>
        <div style={{display:'flex', justifyContent:'space-between', marginBottom:'15px'}}>
           <button onClick={() => setRifaSeleccionada(null)} style={{padding: '8px 15px', cursor: 'pointer', border:'none', background:'transparent', fontSize:'1.1em'}}>⬅ Volver</button>
           <button onClick={() => setVerDashboard(!verDashboard)} style={{padding: '8px 15px', cursor: 'pointer', background: verDashboard ? '#64748b' : '#3b82f6', color:'white', border:'none', borderRadius:'20px'}}>
              {verDashboard ? '🎟️ Ver Boletos' : '📊 Ver Dashboard'}
           </button>
        </div>
        
        <h2 style={{textAlign:'center', color:'#1e40af', margin:0}}>{rifaSeleccionada.nombre}</h2>
        <p style={{textAlign:'center', color:'#666', fontSize:'0.9em', margin:'5px 0'}}>📅 {rifaSeleccionada.fechaSorteo} | 📍 {rifaSeleccionada.lugarSorteo}</p>

        {verDashboard ? (
           <div style={{animation: 'fadeIn 0.5s'}}>
              <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'15px', marginBottom:'20px'}}>
                  <div style={cardStyle}><h3 style={{margin:0, color:'#059669'}}>${stats.totalDinero}</h3><small>Recaudado</small></div>
                  <div style={cardStyle}><h3 style={{margin:0, color:'#2563eb'}}>{stats.porcentaje}%</h3><small>Avance</small></div>
              </div>
              <div style={{width:'100%', height:'20px', background:'#e2e8f0', borderRadius:'10px', overflow:'hidden', marginBottom:'30px'}}>
                 <div style={{width: `${stats.porcentaje}%`, height:'100%', background:'#3b82f6', transition:'1s'}}></div>
              </div>
              <h3>🏆 Ranking Vendedores</h3>
              {stats.ranking.length === 0 ? <p>Sin ventas.</p> : (
                <table style={{width:'100%', borderCollapse:'collapse', background:'white'}}>
                  <thead><tr style={{background:'#f1f5f9'}}><th style={thStyle}>Vendedor</th><th style={thStyle}>Boletos</th><th style={thStyle}>Monto</th></tr></thead>
                  <tbody>
                    {stats.ranking.map((v, i) => (
                      <tr key={i} style={{borderBottom:'1px solid #e2e8f0'}}>
                        <td style={tdStyle}>{v.email.split('@')[0]}</td><td style={tdStyle}>{v.cantidad}</td><td style={tdStyle}><strong>${v.dinero}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
           </div>
        ) : (
           <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(60px, 1fr))', gap: '8px' }}>
              {numeros.map(num => {
                const venta = boletosVendidos[String(num)] 
                return (
                  <button key={num} onClick={() => !venta && abrirVenta(num)} disabled={!!venta} 
                    style={{padding: '8px', background: venta ? '#ef4444' : '#fff', color: venta ? 'white' : 'black', border: '1px solid #ccc', borderRadius: '5px', cursor: venta ? 'not-allowed' : 'pointer', fontWeight: 'bold', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
                    <span style={{fontSize: '1.2em'}}>{num}</span>{venta && <span style={{fontSize: '0.5em'}}>{venta.cliente.split(' ')[0]}</span>}
                  </button>
                )
              })}
           </div>
        )}

        {modalAbierto && (
          <div style={{position: 'fixed', top:0, left:0, width:'100%', height:'100%', background:'rgba(0,0,0,0.6)', display:'flex', justifyContent:'center', alignItems:'center'}}>
            <div style={{background:'white', padding:'25px', borderRadius:'10px', width:'90%', maxWidth:'350px'}}>
              <h2 style={{marginTop:0}}>Vender Boleto #{numeroAComprar}</h2>
              <form onSubmit={confirmarVenta}>
                <label style={labelStyle}>Nombre Cliente:</label>
                <input type="text" value={clienteNombre} onChange={e=>setClienteNombre(e.target.value)} style={inputStyle} required />
                <label style={labelStyle}>Teléfono:</label>
                <input type="tel" value={clienteTelefono} onChange={e=>setClienteTelefono(e.target.value)} style={inputStyle} required />
                <label style={labelStyle}>Método de Pago:</label>
                <select value={metodoPago} onChange={e=>setMetodoPago(e.target.value)} style={inputStyle}>
                  <option value="Efectivo">💵 Efectivo</option>
                  <option value="Transferencia">🏦 Transferencia/Depósito</option>
                  <option value="Tarjeta">💳 Tarjeta</option>
                </select>
                <label style={labelStyle}>Email (Opcional):</label>
                <input type="email" value={clienteEmail} onChange={e=>setClienteEmail(e.target.value)} style={inputStyle} />
                <div style={{display:'flex', gap:'10px', marginTop:'20px'}}>
                  <button type="button" onClick={()=>setModalAbierto(false)} style={{...btnStyle, background:'#94a3b8'}}>Cancelar</button>
                  <button type="submit" style={{...btnStyle, background:'#22c55e'}}>COBRAR 💰</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    )
  }

  // --- VISTA PRINCIPAL (MENU + CONTENIDO) ---
  return (
    <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto', fontFamily: 'Arial' }}>
      {/* HEADER */}
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'20px'}}>
        <h3 style={{margin:0, color:'#1e40af'}}>MasterRifa 🎱</h3>
        <div style={{display:'flex', gap:'10px', alignItems:'center'}}>
           <small style={{color:'#666'}}>{usuario.email}</small>
           <button onClick={() => signOut(auth)} style={{padding:'5px 10px', background:'#ef4444', color:'white', border:'none', borderRadius:'5px', cursor:'pointer'}}>Salir</button>
        </div>
      </div>

      {/* MENU DE NAVEGACIÓN (TABS) */}
      <div style={{display:'flex', borderBottom:'2px solid #e2e8f0', marginBottom:'20px'}}>
         <button 
           onClick={() => setVistaActual('misRifas')}
           style={{
             flex:1, padding:'15px', border:'none', background:'transparent', cursor:'pointer', fontSize:'1rem', fontWeight:'bold',
             color: vistaActual === 'misRifas' ? '#3b82f6' : '#64748b',
             borderBottom: vistaActual === 'misRifas' ? '3px solid #3b82f6' : 'none'
           }}>
           📂 Mis Rifas
         </button>
         <button 
           onClick={() => setVistaActual('crear')}
           style={{
             flex:1, padding:'15px', border:'none', background:'transparent', cursor:'pointer', fontSize:'1rem', fontWeight:'bold',
             color: vistaActual === 'crear' ? '#3b82f6' : '#64748b',
             borderBottom: vistaActual === 'crear' ? '3px solid #3b82f6' : 'none'
           }}>
           ➕ Crear Nueva
         </button>
      </div>

      {/* CONTENIDO SEGÚN LA PESTAÑA */}
      {vistaActual === 'crear' ? (
        // FORMULARIO DE CREAR
        <div style={{animation: 'fadeIn 0.5s'}}>
           <h2 style={{textAlign:'center', color:'#333'}}>Configurar Nueva Rifa</h2>
           <form onSubmit={crearRifa} style={{background:'white', padding:'25px', borderRadius:'10px', boxShadow:'0 2px 5px rgba(0,0,0,0.05)'}}>
             <label style={labelStyle}>Nombre de la Rifa:</label>
             <input type="text" placeholder="Ej: Rifa Navideña" value={nombreRifa} onChange={e=>setNombreRifa(e.target.value)} style={inputStyle} required/>
             
             <div style={{display:'flex', gap:'10px'}}>
               <div style={{flex:1}}>
                  <label style={labelStyle}>Costo:</label>
                  <input type="number" placeholder="$" value={costo} onChange={e=>setCosto(e.target.value)} style={inputStyle} required/>
               </div>
               <div style={{flex:1}}>
                  <label style={labelStyle}>Boletos:</label>
                  <input type="number" placeholder="100" value={boletos} onChange={e=>setBoletos(e.target.value)} style={inputStyle} required/>
               </div>
             </div>

             <div style={{display:'flex', gap:'10px'}}>
               <div style={{flex:1}}>
                 <label style={labelStyle}>Fecha:</label>
                 <input type="date" value={fechaSorteo} onChange={e=>setFechaSorteo(e.target.value)} style={inputStyle} required/>
               </div>
               <div style={{flex:1}}>
                 <label style={labelStyle}>Lugar:</label>
                 <input type="text" placeholder="Ej: Plaza..." value={lugarSorteo} onChange={e=>setLugarSorteo(e.target.value)} style={inputStyle} required/>
               </div>
             </div>

             <label style={labelStyle}>Premios:</label>
             <textarea placeholder="Ej: 1er Lugar: Moto..." value={premios} onChange={e=>setPremios(e.target.value)} style={{...inputStyle, height:'80px'}} required />
             
             <button type="submit" style={{...btnStyle, marginTop:'10px'}}>GUARDAR Y CREAR</button>
          </form>
        </div>
      ) : (
        // LISTA DE RIFAS
        <div style={{animation: 'fadeIn 0.5s'}}>
           {listaRifas.length === 0 ? (
             <div style={{textAlign:'center', marginTop:'50px', color:'#999'}}>
               <p>No tienes rifas activas.</p>
               <button onClick={() => setVistaActual('crear')} style={{color:'#3b82f6', background:'none', border:'none', textDecoration:'underline', cursor:'pointer'}}>Crea una ahora</button>
             </div>
           ) : (
             <div style={{ display: 'grid', gap: '15px' }}>
                {listaRifas.map(rifa => (
                  <div key={rifa.id} onClick={() => setRifaSeleccionada(rifa)} 
                       style={{ border: '1px solid #e2e8f0', padding: '20px', borderRadius: '10px', background: 'white', cursor: 'pointer', boxShadow: '0 2px 5px rgba(0,0,0,0.05)', transition:'transform 0.2s' }}>
                    <div style={{display:'flex', justifyContent:'space-between'}}>
                        <h3 style={{color: '#2563eb', margin:0}}>{rifa.nombre}</h3>
                        <span style={{background:'#eff6ff', color:'#2563eb', padding:'2px 8px', borderRadius:'10px', fontSize:'0.8em', fontWeight:'bold'}}>${rifa.costo}</span>
                    </div>
                    <p style={{margin:'10px 0', color:'#64748b', fontSize:'0.9em'}}>📅 {rifa.fechaSorteo} &nbsp;|&nbsp; 📍 {rifa.lugarSorteo}</p>
                    <div style={{borderTop:'1px solid #f1f5f9', paddingTop:'10px', marginTop:'10px', fontSize:'0.85em', color:'#94a3b8'}}>
                       🎟️ {rifa.totalBoletos} Boletos disponibles
                    </div>
                  </div>
                ))}
             </div>
           )}
        </div>
      )}
    </div>
  )
}

const inputStyle = { width: '100%', padding: '12px', marginBottom: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontSize:'1em' }
const labelStyle = { display:'block', marginBottom:'5px', fontSize:'0.9em', fontWeight:'bold', color:'#334155'}
const btnStyle = { width: '100%', padding: '14px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize:'1em' }
const cardStyle = { background:'white', padding:'20px', borderRadius:'10px', textAlign:'center', boxShadow:'0 2px 5px rgba(0,0,0,0.1)' }
const thStyle = { padding:'12px', borderBottom:'2px solid #e2e8f0', color:'#475569' }
const tdStyle = { padding:'12px', color:'#334155' }

export default App