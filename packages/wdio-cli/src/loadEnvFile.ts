/**
 * load a `.env` file into `process.env`, variables that are already set in the environment are kept
 * @param file  path of the file, defaults to the `.env` file of the current working directory
 */
export function loadEnvFile (file?: string) {
    try {
        process.loadEnvFile(file)
    } catch {
        // there is no `.env` file or it can't be read
    }
}

loadEnvFile()
