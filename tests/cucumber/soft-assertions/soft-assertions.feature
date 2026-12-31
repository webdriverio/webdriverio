Feature: Soft assertions

    Scenario: a step with a failed soft assertion fails
        Given a soft assertion fails

    Scenario: a step that passes on a retry passes
        Given a soft assertion and the step fail once
