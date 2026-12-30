# Play Kings of the Ages

Extract the entire ZIP. Open **Kings-of-the-Ages.html** in a desktop browser. The single-player game, music, artwork and voices all work offline.

## Your first village

1. Choose your language in **Text and voices**. You can change it during a match in **Settings → Sound & language**.
2. Choose **Learn to play** for a guided start or **New Match** to pick a map, opponents and victory condition.
3. Select a villager. Right-click a tree to chop wood or a sheep to collect food.
4. Choose **Economy → House** and click a clear patch of land. Train more villagers at your Town Center.
5. Drag a box around your troops. Right-click to send them somewhere. Press **F1** for help.

## Play the village from the screenshot

Choose **More modes → Load game → Open file** and select **examples/Gatewatch.json**. The match starts paused. Use the pause button to resume.

| Key | Selection |
| --- | --- |
| 1 | Twenty troops in the courtyard |
| 2 | The gate |
| 3 | The monastery with two relics |
| 4 | The university |
| 5 | Both siege engines |

The enemy holds a tower south of the gate. Send your army through the gate or keep the archers behind the wall and let the enemy come to you.

## Command a kingdom together

The host needs Node.js 22 or newer. Use a trusted home network. Keep the files together and start the following command from this folder.

```sh
node tools/room.cjs --lan
```

On macOS the host can also use **KOTA-LAN.command**. The first link is for the host. Keep it private and share only the second link with your guest. Both players open their links in a browser. In **Game mode**, choose **Shared realm** to share one army and economy. Each player can set their own language, camera and selection.

Keep the terminal open. Save the match before pressing **Ctrl+C** to stop the room. Test with two browser profiles on one computer by leaving out `--lan`.
