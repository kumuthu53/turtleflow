# Board files

Each board lives in a single file with the `.turtle` extension. The file holds everything on the board: its columns, cards, descriptions, checklists and theme.

## Working with board files

Because a board is an ordinary file, you can:

- **Back it up** by copying the file.
- **Move or rename it** in your file manager while it is closed in TurtleSlate. A board takes its name from its file name, so renaming `Untitled.turtle` to `Website Launch.turtle` renames the board.
- **Share it** by sending the file to someone else who uses TurtleSlate.
- **Sync it** between computers with a cloud-synced folder. Close the board on one computer before opening it on another, so that changes are not made in two places at once.

## File format

A `.turtle` file is an [SQLite 3](https://sqlite.org/) database, so you can also read it with any SQLite tool. TurtleSlate refuses to open files that are not TurtleSlate boards.
