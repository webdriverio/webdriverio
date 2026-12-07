/**
 * The flags of `mobilecli server start` that the service passes on
 */
export interface MobilecliServerArguments {
    /**
     * The address the server listens on. Use `0.0.0.0` to reach the server
     * from another machine.
     * @default '127.0.0.1'
     */
    address?: string
    /**
     * The port the server listens on. Without it, the service takes port
     * 12000, or a free port if 12000 is in use.
     */
    port?: number
    /**
     * Allow requests from web pages of other origins (`--cors`)
     * @default false
     */
    cors?: boolean
    /**
     * Log more of what mobilecli does (`--verbose`)
     * @default false
     */
    verbose?: boolean
    /**
     * Read the token of mobilecli from a plain file instead of the keyring of
     * the system, for machines without a keyring (`--insecure-storage`)
     * @default false
     */
    insecureStorage?: boolean
}

export interface MobilecliServiceOptions {
    /**
     * The mobilecli binary to start: a path, or a command on the `PATH`.
     * Without it, the service takes mobilecli from your project
     * (`npm install --save-dev mobilecli`), and else from the `PATH`.
     */
    command?: string
    /**
     * The flags of `mobilecli server start`
     */
    args?: MobilecliServerArguments
    /**
     * A folder or file for the log of the mobilecli server. A folder gets a
     * `wdio-mobilecli.log` file. Without it, the service uses the
     * `outputDir` of your config, and else the log of WebdriverIO.
     */
    logPath?: string
    /**
     * How long the server may take to start, in ms
     * @default 30000
     */
    startTimeout?: number
    /**
     * Run mobilecli in its own folder for this test run, so a mobilecli that
     * you run yourself, or another test run, does not share its devices and
     * state. The folder is removed when the run ends. With `false`, the run
     * uses the folder of `MOBILECLI_HOME`, or `~/.mobilecli`.
     * @default true
     */
    isolateDaemon?: boolean
    /**
     * Start the emulator or simulator of `mobilecli:udid` when it is not
     * running
     * @default true
     */
    bootDevices?: boolean
    /**
     * Show the window of an emulator or simulator that the service starts
     * @default false
     */
    headed?: boolean
    /**
     * Shut down the emulators and simulators that the service started when
     * the run ends
     * @default true
     */
    shutdownDevices?: boolean
    /**
     * Install the mobilecli agent on iOS devices before the run, or update
     * it. Android devices need no agent.
     * @default true
     */
    installAgent?: boolean
    /**
     * The `.mobileprovision` file that mobilecli signs its agent with. Needed
     * to install the agent on a real iOS device.
     */
    provisioningProfile?: string
}
