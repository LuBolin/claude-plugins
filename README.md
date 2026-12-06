# Claude Code plugins

Two small plugins for Claude Code.

## autopilot

A button in the prompt footer, **Autopilot: Off / On**. When it is on, Claude makes reasonable assumptions instead of stopping to ask, finishes the task, and lists its assumptions at the end so you can check them. It still asks before anything hard to undo, such as deleting data, committing or pushing. `/assume` toggles it too. It starts off in every new session.

## session-bulk

A **Sessions** button in the prompt footer, and the `/sessions` command. Both open a pane that lists your sessions grouped by folder. Tick sessions one by one, a whole folder at once, or all of them, then archive, unarchive or delete them together. The app asks you to approve each change.

It uses the Claude desktop app's session tools, so it works in the desktop app's Code tab only.

## Install

At the prompt of a terminal session:

```
/plugin install autopilot --marketplace LuBolin/claude-plugins
/plugin install session-bulk --marketplace LuBolin/claude-plugins
```

Answer `y` to add the marketplace, then pick the user scope.

From a shell:

```
claude plugin install autopilot --marketplace LuBolin/claude-plugins
claude plugin install session-bulk --marketplace LuBolin/claude-plugins
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `LuBolin/claude-plugins`, then **Add plugin** for each one.

New sessions load the plugins.
