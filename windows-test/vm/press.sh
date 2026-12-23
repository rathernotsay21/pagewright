#!/bin/bash
# Test only: types what the driver leaves in press.txt on the virtual machine's own keyboard.
cd ~/vm/shared
while sleep 0.5; do
  [ -e press.txt ] || continue
  text=$(cat press.txt); rm press.txt
  docker exec -e TEXT="$text" win bash -c 'exec 3<>/dev/tcp/localhost/7100
    for ((i = 0; i < ${#TEXT}; i++)); do c=${TEXT:i:1}
      case "$c" in " ") k=spc;; ,) k=comma;; .) k=dot;; [A-Z]) k=shift-${c,,};; *) k=$c;; esac
      printf "sendkey %s 25\n" "$k" >&3; sleep 0.07; done' 2>&1 | tail -3
  echo "typed ${#text} keys on the plugged-in keyboard"; touch pressed
done
