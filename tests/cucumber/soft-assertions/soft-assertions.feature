Feature: Soft assertions

    Scenario: a step with a failed soft assertion fails
        Given a soft assertion fails

    Scenario: a step that passes on a retry passes
        Given a soft assertion and the step fail once

    Scenario: a step that only failed softly is retried
        Given only a soft assertion fails once

    Scenario: a skipped step stays skipped
        Given a soft assertion fails in a skipped step
