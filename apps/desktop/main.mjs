import { artisys, profileDirectory } from './src/artisys.mjs';
import { licensedSession } from './src/licensed-session.ts';
import { safeStorage, app, BrowserWindow, ipcMain, protocol, session, dialog, shell } from 'electron';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, sep, extname } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { openDemoStore } from './src/demo-store.ts';
import { openClinicalStore } from './src/clinical-store.ts';
import { createClinicalBridge } from './src/clinical-bridge.ts';
import { RemoteSync } from './src/remote-sync.ts';
import { checkRelease, downloadInstaller } from './src/release-update.mjs';
import { spawn } from 'node:child_process';
import { makeClinicalBackup, restoreClinicalBackup } from './src/clinical-backup.ts';
const here = dirname(fileURLToPath(import.meta.url)),
  root = resolve(here, '../web/dist');
protocol.registerSchemesAsPrivileged([
  { scheme: 'nutriway', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
const origin = 'nutriway://app';
const csp =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};
let scheduled = null,
  backupTimer;
function stopBackups() {
  scheduled = null;
}
async function requireBackupOwner() {
  const ws = await clinicalBridge('/workspaces', 'GET');
  if (ws.status !== 200 || !ws.data.items?.length || ws.data.items.some((x) => x.papel !== 'owner'))
    throw Error('Operação reservada ao proprietário local');
  const all = await clinicalStore.all({ sql: 'SELECT id FROM workspaces', params: [] });
  if (all.some((x) => !ws.data.items.some((y) => y.id === x.id && y.papel === 'owner')))
    throw Error('O proprietário deve ter acesso a todos os consultórios locais para operar backup integral');
}
async function backupTick() {
  if ((license && !license.active()) || !scheduled || maintenance || inflight || Date.now() < scheduled.next)
    return;
  maintenance = true;
  try {
    await requireBackupOwner();
    const { folder, password } = scheduled;
    await makeClinicalBackup(
      clinicalDirectory(),
      resolve(folder, 'nutriway-' + Date.now() + '.nwb'),
      password,
    );
    scheduled.next = Date.now() + 3600000;
  } catch {
    stopBackups();
    dialog.showErrorBox(
      'NutriWay',
      'Backup automático interrompido. Confira o acesso e o espaço disponível e reative em Configurações.',
    );
  } finally {
    maintenance = false;
  }
}
let win,
  store,
  clinicalStore,
  clinicalBridge,
  remoteSync,
  maintenance = false,
  inflight = 0,
  syncing = false,
  autoPair = null,
  autoTimer,
  autoStatus = { state: 'off', message: 'Sincronização automática desativada' };
function stopAuto(message = 'Sincronização automática desativada') {
  autoPair = null;
  autoStatus = { state: 'off', message };
}
async function autoTick() {
  if (!autoPair || !remoteSync || maintenance || inflight || syncing) return;
  const pair = autoPair;
  syncing = true;
  inflight++;
  try {
    const result = await remoteSync.reconcileWorkspace(pair);
    if (autoPair !== pair) return;
    if (result.status === 'conflict') {
      autoPair = null;
      autoStatus = {
        state: 'conflict',
        workspace: pair.localWorkspace,
        message: 'Conflito encontrado. Abra as configurações e compare manualmente.',
      };
    } else
      autoStatus = {
        state: 'active',
        workspace: pair.localWorkspace,
        message: 'Consultório sincronizado',
        lastSync: new Date().toISOString(),
      };
  } catch (e) {
    if (autoPair !== pair) return;
    const msg = e instanceof Error ? e.message : '';
    if (/Entre no servidor|Sessão|Acesso negado|proprietário|desativada/i.test(msg)) {
      stopAuto('Sessão encerrada ou acesso revogado. Conecte novamente.');
    } else
      autoStatus = {
        state: 'pending',
        workspace: pair.localWorkspace,
        message: 'Servidor indisponível ou dados alterados; nova tentativa automática em até 60 segundos.',
      };
  } finally {
    inflight--;
    syncing = false;
  }
}
let license,
  licenseBusy = false,
  licenseTimer,
  opening;
function clinicalDirectory() {
  return license
    ? profileDirectory(app.getPath('userData'), license.email())
    : resolve(app.getPath('userData'), 'clinical-preview');
}
async function openBridge() {
  if (clinicalBridge) return;
  if (!opening)
    opening = (async () => {
      clinicalStore ??= openClinicalStore(clinicalDirectory());
      if (!license) {
        clinicalBridge = createClinicalBridge(clinicalStore);
        return;
      }
      let current = await licensedSession(clinicalStore, license.email());
      let renewed = Date.now(),
        renewing;
      clinicalBridge = async (path, method, data) => {
        if (!license.active()) return { status: 403, data: { error: 'Licença inativa' } };
        if (Date.now() - renewed > 7 * 3600000) {
          renewing ??= licensedSession(clinicalStore, license.email())
            .then((b) => {
              current = b;
              renewed = Date.now();
            })
            .finally(() => {
              renewing = null;
            });
          await renewing;
        }
        return current(path, method, data);
      };
    })().finally(() => {
      opening = null;
    });
  await opening;
}
async function refreshLicense() {
  if (!license || licenseBusy || maintenance) return;
  licenseBusy = true;
  try {
    const previous = license.active();
    await license.refresh();
    if (previous !== license.active() || (!license.active() && clinicalBridge)) {
      stopAuto();
      stopBackups();
      await remoteSync?.disconnect();
      remoteSync = undefined;
      clinicalBridge = undefined;
      win?.webContents.reload();
    }
  } finally {
    licenseBusy = false;
  }
}
function trusted(event, activation = false) {
  if (!activation && license && !license.active()) throw Error('Ative o NutriWay para continuar');
  const f = event.senderFrame;
  if (!win || event.sender !== win.webContents || !f || f.parent !== null || !f.url.startsWith(origin + '/'))
    throw new Error('IPC não autorizado');
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app
    .whenReady()
    .then(async () => {
      if (app.isPackaged && process.platform === 'win32') {
        license = await artisys(app.getPath('userData'), safeStorage);
        await license.refresh();
        licenseTimer = setInterval(() => void refreshLicense().catch(() => {}), 900000);
      }
      ipcMain.handle('artisys:license', async (event, email, code) => {
        trusted(event, true);
        if (!license) return { commercial: false, active: true };
        if (email !== undefined && !license.active() && !licenseBusy) {
          licenseBusy = true;
          try {
            await license.activate(email, code);
          } catch (e) {
            return {
              commercial: true,
              active: false,
              error: e instanceof Error ? e.message : 'Não foi possível ativar.',
            };
          } finally {
            licenseBusy = false;
          }
        }
        return { commercial: true, active: license.active() };
      });
      store = openDemoStore(resolve(app.getPath('userData'), 'demo'));
      backupTimer = setInterval(() => void backupTick(), 61000);
      autoTimer = setInterval(() => void autoTick(), 60000);
      protocol.handle('nutriway', async (req) => {
        try {
          const u = new URL(req.url);
          if (u.hostname !== 'app' || req.method !== 'GET') return new Response(null, { status: 403 });
          const file = resolve(
            root,
            '.' + decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname),
          );
          if (!file.startsWith(root + sep) || !mime[extname(file)])
            return new Response(null, { status: 404 });
          return new Response(await readFile(file), {
            headers: {
              'Content-Type': mime[extname(file)],
              'Content-Security-Policy': csp,
              'X-Content-Type-Options': 'nosniff',
            },
          });
        } catch {
          return new Response(null, { status: 404 });
        }
      });
      const ses = session.defaultSession;
      ses.setPermissionRequestHandler((_w, _p, callback) => callback(false));
      ses.setPermissionCheckHandler(() => false);
      ses.webRequest.onBeforeRequest((details, callback) =>
        callback({ cancel: !details.url.startsWith(origin + '/') && !details.url.startsWith('data:') }),
      );
      for (const [channel, fn] of Object.entries({
        'demo:load': () => store.load(),
        'demo:save': (value) => store.save(value),
        'demo:backup': () => store.backup(),
        'demo:restore': () => {
          store.restore();
          return store.load();
        },
      })) {
        ipcMain.handle(channel, (event, value) => {
          trusted(event);
          return fn(value);
        });
      }
      ipcMain.handle('clinic:request', async (event, path, method, data) => {
        trusted(event);
        if (maintenance || (syncing && ['/logout', '/login', '/register'].includes(path)))
          return { status: 503, data: { error: 'Manutenção local' } };
        inflight++;
        try {
          if (
            license &&
            !(typeof path === 'string' && /^\/(workspaces|w|accept-invite|mail-config)(\/|\?|$)/.test(path))
          )
            return { status: 403, data: { error: 'Conta gerenciada pela ArtiSys' } };
          await openBridge();
          if (path === '/logout' || path === '/login' || path === '/register') {
            stopBackups();
            stopAuto();
            await remoteSync?.disconnect();
            remoteSync = undefined;
          }
          return await clinicalBridge(path, method, data);
        } finally {
          inflight--;
        }
      });
      ipcMain.handle('sync:request', async (event, action, input) => {
        trusted(event);
        if (action === 'autoStatus') return autoStatus;
        if (action === 'autoStop') {
          stopAuto();
          return autoStatus;
        }
        if (maintenance || inflight || !clinicalBridge || !clinicalStore)
          throw Error('Entre no consultório local ou aguarde a operação');
        inflight++;
        syncing = true;
        try {
          const ws = await clinicalBridge('/workspaces', 'GET');
          if (ws.status !== 200) throw Error('Sessão local inválida');
          remoteSync ??= new RemoteSync(clinicalStore, clinicalBridge);
          if (action === 'connect') {
            stopAuto();
            return await remoteSync.connect(input?.origin, input?.email, input?.password);
          }
          if (action === 'progress') return await remoteSync.progress(input);
          if (action === 'patients') return await remoteSync.patients(input?.workspace);
          if (action === 'reconcile') return await remoteSync.reconcile(input);
          if (action === 'workspace') {
            const result = await remoteSync.reconcileWorkspace(input);
            if (result.status === 'aligned' && input?.auto === true) {
              autoPair = { localWorkspace: input.localWorkspace, remoteWorkspace: input.remoteWorkspace };
              autoStatus = {
                state: 'active',
                workspace: input.localWorkspace,
                message: 'Consultório sincronizado',
                lastSync: new Date().toISOString(),
              };
            } else if (result.status === 'conflict') {
              stopAuto('Conflito encontrado; revise manualmente.');
            }
            return result;
          }
          if (action === 'disconnect') {
            stopAuto();
            await remoteSync.disconnect();
            remoteSync = undefined;
            return { ok: true };
          }
          throw Error('Operação de sincronização inválida');
        } finally {
          inflight--;
          syncing = false;
        }
      });
      ipcMain.handle('document:export', async (event, format, bytes) => {
        trusted(event);
        if (
          !['pdf', 'json', 'jpg', 'png'].includes(format) ||
          !(bytes instanceof Uint8Array) ||
          bytes.byteLength > 96 * 1024 * 1024
        )
          throw Error('Documento inválido');
        if (format === 'pdf' && Buffer.from(bytes.subarray(0, 5)).toString() !== '%PDF-')
          throw Error('PDF inválido');
        if (format === 'jpg' && (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255))
          throw Error('JPEG inválido');
        if (format === 'png' && Buffer.from(bytes.subarray(0, 8)).toString('hex') !== '89504e470d0a1a0a')
          throw Error('PNG inválido');
        const file = await dialog.showSaveDialog(win, {
          title: 'Exportar documento',
          defaultPath: 'nutriway-documento.' + format,
          filters: [{ name: format.toUpperCase(), extensions: [format] }],
        });
        if (file.canceled || !file.filePath) return false;
        await writeFile(file.filePath, bytes);
        return true;
      });
      ipcMain.handle('clinical:backup', async (event, mode, password) => {
        trusted(event);
        if (mode === 'status') return Boolean(scheduled);
        if (mode === 'stop' && !maintenance) {
          stopBackups();
          return true;
        }
        if (
          !['backup', 'restore', 'schedule'].includes(mode) ||
          typeof password !== 'string' ||
          password.length < 12 ||
          password.length > 512 ||
          maintenance ||
          inflight
        )
          throw Error('Operação inválida ou banco ocupado');
        if (!clinicalBridge) throw Error('Entre no consultório local');
        maintenance = true;
        try {
          await requireBackupOwner();
          const dir = clinicalDirectory();
          if (mode === 'schedule') {
            const selection = await dialog.showOpenDialog(win, {
              title: 'Pasta de backups cifrados desta sessão',
              properties: ['openDirectory', 'createDirectory'],
            });
            const folder = selection.filePaths[0];
            if (selection.canceled || !folder) return false;
            await requireBackupOwner();
            await makeClinicalBackup(dir, resolve(folder, 'nutriway-' + Date.now() + '.nwb'), password);
            scheduled = { folder, password, next: Date.now() + 3600000 };
            return true;
          }
          if (mode === 'backup') {
            const file = await dialog.showSaveDialog(win, {
              title: 'Backup integral cifrado (todos os dados desta instalação)',
              defaultPath: 'nutriway-' + new Date().toISOString().slice(0, 10) + '.nwb',
              filters: [{ name: 'NutriWay Backup', extensions: ['nwb'] }],
            });
            if (file.canceled || !file.filePath) return false;
            await makeClinicalBackup(dir, file.filePath, password);
            return true;
          }
          const file = await dialog.showOpenDialog(win, {
            title: 'Restaurar backup integral',
            properties: ['openFile'],
            filters: [{ name: 'NutriWay Backup', extensions: ['nwb'] }],
          });
          if (file.canceled || !file.filePaths[0]) return false;
          const confirm = await dialog.showMessageBox(win, {
            type: 'warning',
            buttons: ['Cancelar', 'Restaurar'],
            defaultId: 0,
            cancelId: 0,
            message:
              'Substituir o banco clínico local completo? Uma cópia anterior permanecerá no computador. Será necessário entrar novamente.',
          });
          if (confirm.response !== 1) return false;
          stopBackups();
          stopAuto();
          await remoteSync?.disconnect();
          remoteSync = undefined;
          clinicalStore.close();
          clinicalStore = undefined;
          clinicalBridge = undefined;
          await restoreClinicalBackup(dir, file.filePaths[0], password, license?.email());
          win.webContents.reload();
          return true;
        } finally {
          maintenance = false;
        }
      });
      win = new BrowserWindow({
        width: 1366,
        height: 900,
        minWidth: 390,
        minHeight: 650,
        title: 'NutriWay ' + app.getVersion(),
        webPreferences: {
          preload: resolve(here, 'preload.cjs'),
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          webSecurity: true,
          webviewTag: false,
        },
      });
      win.webContents.on('will-prevent-unload', (event) => {
        const choice = dialog.showMessageBoxSync(win, {
          type: 'warning',
          buttons: ['Continuar editando', 'Descartar e sair'],
          defaultId: 0,
          cancelId: 0,
          message: 'Há alterações não salvas ou uma operação em andamento.',
          detail: 'Aguarde a gravação ou salve o rascunho antes de fechar.',
        });
        if (choice === 1) event.preventDefault();
      });
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      win.webContents.on('will-navigate', (event, url) => {
        if (!url.startsWith(origin + '/')) event.preventDefault();
      });
      win.webContents.on('will-attach-webview', (event) => event.preventDefault());
      await win.loadURL(origin + '/index.html');
      // Consulta apenas metadados públicos; falha de rede nunca impede uso offline.
      if (app.isPackaged && !process.env.NUTRIWAY_QA_PHASE) {
        void checkRelease(app.getVersion())
          .then(async (offer) => {
            if (!offer || !win || win.isDestroyed()) return;
            const answer = await dialog.showMessageBox(win, {
              type: 'info',
              title: 'Atualização disponível',
              message: 'NutriWay ' + offer.version + ' está disponível.',
              detail: offer.installer
                ? 'Baixar o instalador verificado? Salve seus rascunhos e faça backup clínico antes de instalar.'
                : 'Instalador automático indisponível nesta plataforma. Abra a página oficial se desejar.',
              buttons: ['Agora não', offer.installer ? 'Baixar e instalar agora' : 'Abrir página da versão'],
              defaultId: 0,
              cancelId: 0,
            });
            if (answer.response !== 1) return;
            if (!offer.installer) {
              await shell.openExternal(offer.url);
              return;
            }
            let downloaded;
            try {
              downloaded = await downloadInstaller(offer.installer);
              if (!win || win.isDestroyed()) return;
              const ready = await dialog.showMessageBox(win, {
                type: 'question',
                title: 'Instalador verificado',
                message: 'Fechar NutriWay e instalar a atualização?',
                detail: 'Confirme que salvou os rascunhos e fez o backup. O banco local não será removido.',
                buttons: ['Cancelar', 'Instalar agora'],
                defaultId: 0,
                cancelId: 0,
              });
              if (ready.response !== 1) return;
              if (maintenance || inflight || syncing) throw Error('Banco ocupado. Tente novamente ao abrir.');
              maintenance = true;
              stopAuto();
              const child = spawn(downloaded.file, ['/RESTARTAPPLICATIONS=no'], {
                detached: true,
                stdio: 'ignore',
                windowsHide: false,
              });
              await new Promise((resolve, reject) => {
                child.once('spawn', resolve);
                child.once('error', reject);
              });
              child.unref();
              downloaded = undefined;
              app.quit();
            } catch (error) {
              maintenance = false;
              if (win && !win.isDestroyed())
                await dialog.showMessageBox(win, {
                  type: 'error',
                  title: 'Atualização não instalada',
                  message: error instanceof Error ? error.message : 'Falha na atualização',
                  detail: 'O sistema continua disponível. Nenhum dado local foi removido.',
                });
            } finally {
              await downloaded?.cleanup().catch(() => {});
            }
          })
          .catch(() => {});
      }
    })
    .catch((error) => {
      console.error(error);
      app.exit(1);
    });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    clearInterval(licenseTimer);
    clearInterval(backupTimer);
    stopBackups();
    clearInterval(autoTimer);
    stopAuto();
    store?.close();
    clinicalStore?.close();
    store = undefined;
    clinicalStore = undefined;
    clinicalBridge = undefined;
  });
}
