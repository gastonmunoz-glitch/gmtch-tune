# Auditoria Produccion V1 - GMTCH Tune OS

Version: V1  
Fecha: 2026-06-28  
Objetivo: preparar operacion real y reset controlado de datos demo sin borrar nada durante esta auditoria.

## Hallazgos Criticos

1. **API frontend apuntaba a Railway antiguo.**  
   `frontend/src/services/api.js` usaba `https://gmtch-tune-production.up.railway.app/api`. Esto podia hacer que `gmtchtune.com` consumiera una API distinta a `https://api.gmtchtune.com/api`.

2. **CORS estaba abierto a cualquier origen.**  
   `backend/server.js` aceptaba y reflejaba cualquier `Origin`. Esto era riesgoso antes de abrir Portal Masters externo.

3. **Usuario OWNER se reseteaba en cada arranque.**  
   La credencial histórica fue retirada. El bootstrap OWNER ahora exige configuración fuerte, explícita y de un solo uso.

4. **Uploads locales privados.**
   El filesystem local sigue siendo temporal, pero `/uploads` ya no se publica. La descarga interna exige autenticación, empresa, permiso y un identificador de registro.

5. **Ruta antigua `/api/files/upload-ecu`.**  
   Responde `410 FLUJO_ARCHIVO_LEGACY_DESHABILITADO` antes de ejecutar Multer o el handler historico. No se debe reactivar mientras no tenga registro, empresa y orden tenant-safe. El componente antiguo `frontend/src/pages/FileService.jsx` aun referencia `http://localhost:3000/api/files/upload-ecu`; solo es alcanzable desde el tambien antiguo `frontend/src/pages/Dashboard.jsx`, que no esta montado por el `App.jsx` activo. Una integracion externa que todavia llame a esta ruta recibira 410 y ya no disparara el webhook historico.

## Hallazgos Medios

- No hay rate limit real para login interno ni portal externo. Portal registra intentos fallidos, pero no bloquea.
- En desarrollo existen fallbacks locales en los middlewares. En produccion, `JWT_SECRET` y `PORTAL_JWT_SECRET` deben existir, ser distintos, tener al menos 32 bytes y no ser placeholders conocidos.
- Descargas Portal Masters requieren token, pero las rutas guardadas en BD deberian validarse siempre contra directorio permitido o storage externo.
- Finanzas tiene proteccion backend para valores OWNER/ADMIN, pero la ruta `/finanzas` tambien permite roles operativos para comprobantes. Conviene separar una pantalla "Comprobantes" de "Finanzas completa".
- `App.jsx` y `FinanzasPage.jsx` estan grandes. Riesgo de mantenimiento, no de operacion inmediata.
- Hay paginas antiguas no usadas directamente: `Dashboard.jsx`, `Login.jsx`, `FileService.jsx`. No se eliminaron.
- PWA esta bien preparada, pero push real aun no existe.

## Mejoras Aplicadas

- `frontend/src/services/api.js` ahora usa `VITE_API_URL` con fallback oficial `https://api.gmtchtune.com/api`.
- `frontend/src/services/portalApi.js` queda alineado al fallback oficial.
- `backend/server.js` ahora limita CORS a dominios oficiales, localhost y variables `FRONTEND_URL` / `FRONTEND_URLS`.
- `backend/server.js` agrega headers defensivos: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`.
- `backend/server.js` no modifica ni reactiva un OWNER existente durante el arranque.
- `backend/server.js` bloquea `/uploads`; los endpoints privados responden con `no-store`, `nosniff` y descarga como adjunto.
- `docs/SMOKE_TEST_PROD_V1.md` actualiza API base a `https://api.gmtchtune.com/api`.

## Permisos y Roles

- OWNER/ADMIN ven finanzas, caja, utilidad, fondo, cierres y valores de material.
- Roles operativos no ven metricas comerciales en dashboard.
- Portal externo usa `portalToken`; plataforma interna usa `token`.
- `/portal-admin` queda protegido por token interno y rol OWNER.
- `/portal/files` queda protegido por `portalToken`.
- Recepcion puede subir comprobantes por flujo operativo, pero no valida ni cierra finanzas.

## Notificaciones

- Modelo `Notificacion` incluye `accion_url`, `accion_tipo`, `entidad_tipo`, `entidad_id` y `metadata`.
- Click en campana o alerta flotante navega a `accion_url` cuando existe.
- Fallbacks cubren orden, archivo ECU, portal admin, bitacora y postventa.
- Recordatorios no crean duplicados por nivel gracias a `recordatorio_de_id` y `recordatorio_nivel`.
- Sonido normal/fuerte/tsunami depende de activacion del usuario.

## Finanzas

- Ingresos pagados y pendientes se calculan separados.
- Comprobantes no se descargan publicamente; requieren endpoint autenticado.
- Sueldos, fondo, cierre semanal y utilidad se exigen por backend con OWNER/ADMIN.
- Cierre semanal es control interno y no reemplaza contabilidad formal.

## File Service y Portal Masters

- File Service interno mantiene MOD, post escritura, correcciones, responsables y nueva lectura.
- Asignaciones de File Service solo pueden ser creadas o modificadas por OWNER, ADMIN o SUPERVISOR, siempre hacia usuarios activos de la misma empresa. Como medida fail-closed, TUNER y OPERADOR_ECU no pueden completar el alta directa de un File Service normal enviando responsables desde el cliente; temporalmente debe crearlo/asignarlo una jefatura hasta disponer de un endpoint de asignacion dedicado y auditado.
- Las asignaciones de orden tambien quedan limitadas a OWNER, ADMIN y SUPERVISOR. RECEPCION y OPERADOR_ECU pueden conservar sus operaciones que no cambian responsables, pero no pueden completar desde el cliente un alta que exija responsable; temporalmente una jefatura debe crear/asignar la orden. Los roles tecnicos no pueden usar el PATCH general para autoasignarse ni obtener acceso a fotos, scanner u otros archivos privados.
- Portal Masters separa login externo y admin interno.
- Descarga MOD externa descuenta creditos solo una vez y bloquea si no hay saldo.
- Nueva lectura requerida queda trazada en auditoria.
- Riesgo pendiente: migrar archivos locales a R2/S3 con URLs firmadas.

## PWA iOS

- Manifest creado con start `/login`, scope `/`, standalone e iconos.
- `sw.js` no cachea `/api` ni `/uploads`.
- Push event queda preparado, pero falta backend Web Push.
- Documentacion en `docs/PWA_IOS_GMTCH.md`.

## Storage y Archivos Locales

Directorios locales detectados:

- `backend/src/uploads/ecu`
- `backend/src/uploads/ecu_files`
- `backend/src/uploads/fotos`
- `backend/src/uploads/scanner`
- `backend/src/uploads/comprobantes`
- `backend/src/portal_uploads`

Riesgo Railway: filesystem local puede no ser persistente entre deploys o replicas. Fase siguiente recomendada: Cloudflare R2 o S3 compatible, con descargas autenticadas/firmadas.

## Checklist Antes de Reset

- Confirmar backup PostgreSQL Railway.
- Confirmar backup manual de uploads locales si contienen evidencia util.
- Confirmar, mediante evidencia operativa externa al repositorio, la rotacion o revocacion de todas las credenciales que hayan existido en el historial Git: acceso de base de datos, firmas JWT y credenciales del proveedor de archivos. `.gitignore` no protege secretos ya versionados y no reemplaza esta rotacion.
- Para una base sin OWNER, habilitar temporalmente `OWNER_BOOTSTRAP_ENABLED`, definir `OWNER_INITIAL_USERNAME` y una `OWNER_INITIAL_PASSWORD` fuerte; retirar el opt-in después.
- Confirmar `JWT_SECRET` y `PORTAL_JWT_SECRET` aleatorios, distintos y de al menos 32 bytes en Railway. Los marcadores de `.env.example` son invalidos deliberadamente.
- Confirmar `FRONTEND_URL=https://gmtchtune.com`.
- Confirmar `FRONTEND_URLS=https://gmtchtune.com,https://www.gmtchtune.com`.
- Confirmar `VITE_API_URL=https://api.gmtchtune.com/api` en frontend.
- Ejecutar smoke test con token OWNER.
- Revisar que Portal Masters real tenga cuentas/usuarios que se quieran conservar.

## Rotacion Operativa del OWNER Existente

El bootstrap no cambia la contrasena de un OWNER existente. La rotacion debe hacerse en una ventana de mantenimiento mediante el flujo interno ya disponible:

Este procedimiento es aceptable solamente mientras Gmtch sea el unico tenant operativo. El endpoint actual de usuarios busca por `id` global y no impone la misma politica de fortaleza del bootstrap; antes de confirmar el cambio se debe verificar manualmente que el `id` pertenece al OWNER Gmtch y que la nueva contrasena cumple 16-72 bytes, al menos tres categorias y no contiene el username. No usar este procedimiento para administrar un segundo tenant hasta que el endpoint quede tenant-safe.

1. Ingresar con un OWNER autorizado y abrir `/usuarios`.
2. Identificar el OWNER existente por `id` y `username`; no crear un segundo OWNER para reemplazarlo.
3. Generar una contrasena unica en un gestor de contrasenas. No copiarla a tickets, chats, logs, documentacion ni variables de bootstrap.
4. Usar la accion **Cambiar contrasena** de `/usuarios`, que envia `PATCH /api/usuarios/:id` con el campo `password`. La ruta exige autenticacion y rol OWNER; el modelo almacena el hash.
5. Cerrar la sesion usada para la operacion y comprobar el nuevo acceso en una sesion privada antes de cerrar la ventana de mantenimiento.
6. Mantener `OWNER_BOOTSTRAP_ENABLED=false` y vaciar `OWNER_INITIAL_USERNAME` y `OWNER_INITIAL_PASSWORD` despues de comprobar el acceso.
7. Si existe sospecha de una sesion ya comprometida, rotar tambien ambos secretos JWT en la misma ventana. Esto invalida los tokens emitidos anteriormente y obliga a todos los usuarios internos y Portal a volver a iniciar sesion.

Limitacion conocida: el cambio de contrasena no revoca por si solo los JWT ya emitidos. Hasta implementar revocacion de sesiones, la rotacion de secretos JWT es el mecanismo operativo para invalidarlos globalmente.

## Tablas a Limpiar en Reset Controlado

No ejecutar desde esta auditoria. Orden recomendado si se quiere dejar operacion desde cero:

1. `notificaciones`
2. `bitacora_operativa`
3. `comprobantes_pago`
4. `movimientos_financieros`
5. `fondo_reserva_movimientos`
6. `cierres_semanales`
7. `materiales_recuperados`
8. `fotos_vehiculo`
9. `diagnosticos`
10. `archivos_ecu`
11. `ordenes_trabajo`
12. `vehiculos`
13. `clientes`

Portal Masters, solo si eran pruebas:

1. `portal_auditoria_eventos`
2. `portal_credito_movimientos`
3. `portal_file_services`
4. `portal_usuarios`
5. `portal_cuentas`

## Tablas a Conservar

- `Usuarios`
- Cuentas/usuarios portal reales si ya existen.
- Cualquier tabla de configuracion futura.

## Checklist Despues de Reset

- Crear/validar usuarios reales: OWNER, RECEPCION, OPERADOR_ECU, MECANICO, TUNER.
- Crear cliente real de prueba controlada.
- Crear vehiculo real de prueba controlada.
- Crear orden, subir foto, diagnostico y File Service si aplica.
- Validar post escritura y finalizar tecnico.
- Validar pago/entrega solo con monto real.
- Validar dashboard sin datos demo.
- Validar notificacion accionable.
- Validar Portal Masters con una cuenta externa real o de prueba aprobada.
- Ejecutar `node scripts/smoke-prod.js`.

## Prioridad Siguiente

1. Rotar credenciales administrativas y secretos JWT antes de cargar datos reales.
2. Configurar rate limit para login interno y portal.
3. Migrar uploads a R2/S3 con descargas autenticadas.
4. Separar UI de Comprobantes operativos de Finanzas completa.
5. Reemplazar cualquier consumidor externo de `/api/files/upload-ecu`; la ruta permanece deshabilitada con 410 hasta disponer de un flujo tenant-safe.
6. Refactor gradual de `App.jsx` y `FinanzasPage.jsx`.
7. Implementar Web Push real solo despues de estabilizar operacion.
