
import { app, BrowserWindow, ipcMain, session, type IpcMainInvokeEvent } from 'electron'
import { appendFileSync, existsSync, mkdirSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { registerDeviceHub, type DeviceHubHandle } from './device-hub/index.js'
import { scanHardware } from './services/hardware'

const devServerUrl = process.env.ELECTRON_RENDERER_URL
const rendererFile = join(__dirname, '../renderer/index.html')
let deviceHubHandle: DeviceHubHandle | null = null

function isTrustedRendererUrl(candidate: string): boolean {
  if (devServerUrl) {
    try {
      return new URL(candidate).origin === new URL(devServerUrl).origin
    } catch {
      return false
    }
  }

  return candidate === pathToFileURL(rendererFile).href
}

function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const senderUrl = event.senderFrame?.url

  if (!senderUrl || !isTrustedRendererUrl(senderUrl)) {
    throw new Error('Blocked IPC request from an untrusted renderer.')
  }
}

function logDiagnostic(
  message: string,
  level: 'INFO' | 'WARN' | 'ERROR' = 'INFO',
): void {
  try {
    const logDirectory = app.getPath('logs')
    mkdirSync(logDirectory, { recursive: true })

    const logFile = join(logDirectory, 'gamehub.log')
    const maxSize = 10 * 1024 * 1024 // 10 MB

    if (existsSync(logFile)) {
      const stat = statSync(logFile)

      if (stat.size >= maxSize) {
        // En eski yedeği sil.
        const oldestBackup = join(logDirectory, 'gamehub.log.5')

        if (existsSync(oldestBackup)) {
          unlinkSync(oldestBackup)
        }

        // Yedekleri en eskiden başlayarak kaydır.
        for (let i = 4; i >= 1; i--) {
          const oldFile = join(logDirectory, `gamehub.log.${i}`)
          const newFile = join(logDirectory, `gamehub.log.${i + 1}`)

          if (existsSync(oldFile)) {
            if (existsSync(newFile)) {
              unlinkSync(newFile)
            }

            renameSync(oldFile, newFile)
          }
        }

        // Mevcut log dosyasını ilk yedek olarak taşı.
        const firstBackup = join(logDirectory, 'gamehub.log.1')

        if (existsSync(firstBackup)) {
          unlinkSync(firstBackup)
        }

        renameSync(logFile, firstBackup)
      }
    }

    const logEntry = `${new Date().toISOString()} [${level}] ${message}\n`
    appendFileSync(logFile, logEntry, 'utf8')
  } catch {
    // Logging must never prevent the app from opening.
  }
}

function createMainWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 760,
    minHeight: 560,
    backgroundColor: '#090e14',
    show: false,
    title: 'GameHub',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  })

  // Boş koyu pencereyi göstermeyip renderer hazır olduğunda pencereyi aç.
  mainWindow.once('ready-to-show', () => mainWindow.show())

  deviceHubHandle = registerDeviceHub(mainWindow, { log: logDiagnostic })

  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl)
  } else {
    void mainWindow.loadFile(rendererFile)
  }
}

app.whenReady().then(() => {
  app.setAppLogsPath()
  app.on('before-quit', () => deviceHubHandle?.dispose())

  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false)
  })

  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))

    contents.on('will-navigate', (event, navigationUrl) => {
      if (!isTrustedRendererUrl(navigationUrl)) event.preventDefault()
    })
  })

  ipcMain.handle('app:get-version', (event) => {
    assertTrustedSender(event)
    return app.getVersion()
  })

  ipcMain.handle('hardware:scan', (event) => {
    assertTrustedSender(event)
    return scanHardware()
  })

  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
