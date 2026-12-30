# Mira

Mira shows one person what their factory is doing in every project, what it costs and what waits for them. The factory does the work, and the person decides, on GitHub or from Mira.

## Language

**Factory**:
The separate system that turns GitHub issues into pull requests by running agents.
_Avoid_: Engine, runner

**Blueprint**:
The stages a project's tasks can go through, and which stage can follow which. Each project has its own, and it can branch or loop back.
_Avoid_: Workflow, pipeline, process

**Task**:
Everything the factory did for one issue, over all its tries.
_Avoid_: Job, ticket, Delivery

**Try**:
One pass of a task through the factory, from its start to its outcome. The factory calls it a Delivery, and its daily limit counts tries, not tasks. It is not a Run, which is one agent call within a try.
_Avoid_: Attempt, run, Delivery

**Change round**:
A try that updates the pull request an earlier try opened, instead of opening a new one.
_Avoid_: Retry, rework

**Sent back**:
Said of work that goes to an earlier stage of its Blueprint, whichever stage sends it, such as from review to implement.
_Avoid_: Bounced, rejected, returned

**Split task**:
A task whose issue was too big for one pull request, so the factory made smaller issues of it, each a task of its own once it starts. It asks nothing, unless the factory says that something is missing.
_Avoid_: Epic, parent, needs an answer

**Outside work**:
A pull request the person opened without the factory. It has no tries, steps or cost, and is never called a task.
_Avoid_: Manual task, external task

**Waiting for you**:
Said of a task or outside work that can't go on until the person acts, such as a pull request to review, a question to answer, or a task cut short because the factory stopped. A pull request does not wait for you while its CI runs.
_Avoid_: Blocked, pending, inbox

**Snoozed**:
Said of something that waits for you, but that the person put off until a time or until something changes. It comes back early if what it asks changes.
_Avoid_: Muted, hidden, postponed, dismissed

**Reading mark**:
The last commit of an open pull request that the person read in Mira, which is what "since you last looked" counts from. Opening a file's diff sets it, passing through the page does not.
_Avoid_: Bookmark, seen, last visit

**Reviewed file**:
A file of an open pull request that the person marked as done reading, in Mira only. The mark goes away when a commit changes that file.
_Avoid_: Viewed, read, approved

**Hidden project**:
A project the person chose not to follow. It is on no screen and announces nothing, but the factory still works on it and its cost still counts in the day.
_Avoid_: Muted, archived, ignored

**Machine**:
The place in World that shows one project's work, with a station for each stage of its Blueprint. Every project the factory has worked on has one, even when nothing runs there, unless it is a hidden project. All machines belong to the one factory.
_Avoid_: Island, building, factory, map
