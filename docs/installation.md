# Installation

TurtleSlate is distributed as ready-made installers on the project's GitHub Releases page.

1. Go to the [TurtleSlate releases page](https://github.com/kumuthu53/turtleslate/releases).
2. Open the latest release and expand **Assets**.
3. Download the file for your system (`<version>` is the release number, for example `0.1.0`):

| System | File to download |
| --- | --- |
| Windows | `TurtleSlate_<version>_x64-setup.exe` (or the `.msi` installer) |
| macOS, Apple silicon (M1 and later) | `TurtleSlate_<version>_aarch64.dmg` |
| macOS, Intel | `TurtleSlate_<version>_x64.dmg` |
| Linux, Debian or Ubuntu | `TurtleSlate_<version>_amd64.deb` |
| Linux, Fedora or openSUSE | `TurtleSlate-<version>-1.x86_64.rpm` |
| Linux, any distribution | `TurtleSlate_<version>_amd64.AppImage` |

4. Install it:
    - **Windows**: run the installer.
    - **macOS**: open the `.dmg` and drag **TurtleSlate** into **Applications**.
    - **Linux**: open the `.deb` or `.rpm` with your software installer. To use the AppImage instead, make it executable (`chmod +x TurtleSlate_*.AppImage`) and run it.

When installed, TurtleSlate registers itself as the app for `.turtle` files, so you can open a board by double-clicking it.

!!! note
    The installers are not code-signed yet. Windows may show a SmartScreen warning: choose **More info**, then **Run anyway**. macOS may say the app is from an unidentified developer: Control-click the app in **Applications**, choose **Open**, and confirm.
