# VaultMaster (Windows Desktop Setup)

This application is built as a local-first, encrypted password manager. It is already configured for the Windows desktop environment using **Electron** and **electron-builder**.

## Local Installation & Build

To run this on your Windows machine:

1. **Install Dependencies:**
   ```bash
   npm install
   ```

2. **Run in Development Mode:**
   This will start the Vite server and open the app in an Electron window.
   ```bash
   npm run dev:electron
   ```

3. **Build the Windows Application (.exe):**
   This command compiles the frontend and uses `electron-builder` to create a standalone, portable Windows executable.
   ```bash
   npm run dist:win
   ```
   Check the `release/` folder for your compiled `VaultMaster.exe`.

## Key Desktop Features
- **Local Storage:** All passwords are stored in your computer's local storage, encrypted with AES. No data ever leaves your machine unless you manually export it.
- **Import/Export:** Support for Excel (.xlsx), CSV, and full JSON configuration backups.
- **Security:** Requires a master password to unlock. Data is encrypted using `crypto-js`.

## Project Structure
- `main.cjs`: Electron main process configuration.
- `src/lib/crypto.ts`: AES encryption/decryption logic.
- `package.json`: Contains the `electron-builder` configuration for Windows.
