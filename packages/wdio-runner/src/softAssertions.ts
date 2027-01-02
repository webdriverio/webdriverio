import { SoftAssertService, SoftAssertionService } from 'expect-webdriverio'

import { setAttemptListener } from '@wdio/utils'
import type { Frameworks } from '@wdio/types'

/**
 * The service keeps the soft failures of a test or step that failed for another reason, as it
 * only asserts passed ones. Drop them when it runs again, else a retry that passes fails with
 * the soft failures of an earlier attempt.
 */
const clearFailures = () => SoftAssertService.getInstance().clearFailures()

export class RunnerSoftAssertionService extends SoftAssertionService {
    private _isStep = false

    constructor (options: { autoAssertOnTestEnd: boolean }) {
        super(options)
        setAttemptListener({
            /**
             * `afterTest` and `afterStep` are too late for a retry. Hooks have no current test.
             * A Cucumber step that returns `pending` or `skipped` has not passed.
             */
            onPass: (value) => {
                if (this._isStep && (value === 'pending' || value === 'skipped')) {
                    return
                }
                const store = SoftAssertService.getInstance()
                if (options.autoAssertOnTestEnd && store.getCurrentTestId()) {
                    store.assertNoFailures()
                }
            },
            onRetry: clearFailures
        })
    }

    beforeTest (test: Frameworks.Test) {
        this._isStep = false
        super.beforeTest(test)
        clearFailures()
    }

    beforeStep (...args: Parameters<SoftAssertionService['beforeStep']>) {
        this._isStep = true
        super.beforeStep(...args)
        clearFailures()
    }
}
