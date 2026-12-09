# Getting started

## The start screen

When you start TurtleSlate without opening a board, it shows the start screen.

![The TurtleSlate start screen](../images/launcher.png)

- **Create New Board…** asks where to save a new board file, then opens it.
- **Open Existing Board…** asks you to pick a `.turtle` file, then opens it.

Both use your system's own file dialog.

## Your first board

A new board is named after its file and starts with three columns: `backlog`, `in-progress` and `done`.

![A new board with the three starting columns](../images/new-board.png)

Rename them, delete them or add more to match how you work. See [Columns](columns.md) and [Cards](cards.md).

## The board window

![A board in use](../images/board.png)

The header at the top shows:

![The board header](../images/board-header.png)

- The **board name** and the **path** to its file, so you always know which file you are editing.
- **New Board**: create another board. It opens in a new window.
- **Open Board**: open another board file. It opens in a new window.
- The **gear button**: [Settings](settings.md) for dark mode and zoom.

Below the header are the board's columns, with an **Add Column** button after the last one. If the columns don't fit the window, scroll sideways.

## Opening boards

You can open a board in several ways:

- From the start screen, with **Open Existing Board…**.
- From a board window, with **Open Board** in the header.
- By double-clicking a `.turtle` file in your file manager, or with **Open With → TurtleSlate**.
- From a terminal: `turtleslate path/to/board.turtle`.

Each board opens in its own window. If the board is already open, TurtleSlate brings its window to the front instead of opening it twice.

## Saving

There is nothing to save. Every change you make (adding a card, ticking a checklist item, dragging a column) is written to the board file straight away. Close the window whenever you are done.
