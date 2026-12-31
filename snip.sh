#!/bin/bash
# Snippet Manager in Bash

# TODO: add trash


case "$(uname -s)" in
    Darwin)
        # macOS code here
        ;;
    Linux)
        # Linux code here
        ;;
    *)
        echo "Unsupported OS"
        exit 1
        ;;
esac


SNIP_DIR="$HOME/.snip"
SNIP_CONFIG="$HOME/.snip/.env"
SNIPPETS_DIR="$SNIP_DIR/snippets"
SNIP_GPG_ID_FILEPATH="$SNIP_DIR/.gpgid"

if [ ! -e "$SNIPPETS_DIR" ]; then
    echo "[i] \"$SNIPPETS_DIR\" doesn't exists. Creating it..."
    mkdir -p "$SNIPPETS_DIR"

    touch "$SNIP_CONFIG"

    echo "EDITOR=vim" > "$SNIP_CONFIG"
fi

# Read dotenv
set -o allexport
source $SNIP_CONFIG
set +o allexport

cmds=(
"help"
"add"
"edit"
"del"
"list"
"search"
"show"
"raw"
"run"
"share"
"sync"
"config"
"runrofi"
"gpg_id"
"encrypt"
"decrypt"
"doctor"
"otp"
"password"
"api"
"prompt"
"put"
)

alss=(
"h" #help
"a" #add
"e" #edit
"d" #del
"ls" #list
"fzf" #search
"s" #show
"rw" #raw - don't parse variables
"r" #run snippet
"shr" #share
"u" #sync
"c" #config
"rf" #rofi
"gi" #gpg-id
"enc"
"dec"
"doc"
"otp"
"psw"
"api"
"pm"
"put"
)

msgs=(
"Print this help"
"add snippet <snippet_path>"
"edit snippet <snippet_path>"
"del snippet <snippet_path>"
"list snippets [<optional_snippets_folder>]"
"search snippet (requires fzf and bat): Additional args (default is show) -> -e|--edit or -s|--show or -d|--delete"
"show <snippet_path> [--raw] | Print snippet in the terminal; if contains variable asks user for values. With --raw flag skip var parsing."
"raw <snippet_path> | Shortcut for show <snippet_path> --raw"
"run <snippet_path> | Run the snippet in a safe way, ask before run; if contains variable asks user for values"
"share|shr <snippet_path> (get a share link, similar to pastebin)"
"sync and push with git repository"
"config show and set config vars <varname>"
"run rofi (requires rofi)"
"gpg_id set gpg-id to encrypt / unencrypt"
"encrypt a snippet using gpg_id in $SNIP_GPG_ID_FILEPATH"
"decrypt a snippet using gpg_id in $SNIP_GPG_ID_FILEPATH"
"Check if all requirements are met"
"Store OTP secrets in otp folder. If otp exists, show the code else it create a new one."
"Store passwords in passwords folder. If password exists, show the password else create new one."
"Store api keys in api folder. If api exists, show the api else create new one."
"Store AI prompts, supports variables @{var}"
"Create a snippet from stdin, without prompts"
)

COUNT=${#cmds[@]}

abort() {
    if [ -n "$(which gum)" ]; then
        gum log --level error $1
    else
        echo -e "[!] $1"
    fi

    exit 1
}

doctor() {
    ALL_OK=false
    if [ -n "$(which gum)" ]; then
        ALL_OK=true
        echo "✅ gum is installed"
    else
        ALL_OK=false
        echo "⚠️ gum is not installed (required). Install it from here: https://github.com/charmbracelet/gum"
    fi

    echo

    if [ -n "$(which fzf)" ]; then
        ALL_OK=true
        echo "✅ fzf is installed"
    else
        ALL_OK=false
        echo "⚠️ fzf is not installed (required). Install it from here: https://github.com/junegunn/fzf"
    fi

    echo

    if [ -n "$(which bat)" ]; then
        ALL_OK=true
        echo "✅ bat is installed"
    else
        ALL_OK=false
        echo "⚠️ bat is not installed (required). Install it from here: https://github.com/sharkdp/bat"
    fi

    echo

    if [ -n "$(which gpg)" ]; then
        ALL_OK=true
        echo "✅ gpg is installed"
    else
        ALL_OK=false
        echo "⚠️ gpg is not installed (required). Install it before using snip."
    fi

    echo
    echo

    if [ "$ALL_OK" = true ]; then
        echo "✅ All required tools are installed"
    else
        echo "⚠️ Some required tools are missing. Please install them before using snip."
    fi
}

add() {
    s_path="$1"

    if [ -z "$1" ]; then
        s_path=$(gum input --placeholder "Snippet path")
    fi

    snippet_path="$SNIPPETS_DIR/$s_path"
    filename=""

    isValid="$(echo "$snippet_path" | grep /)"

    if [ -n "$isValid" ]; then
        filename=$(basename "$snippet_path")
        snippet_path=$(dirname "$snippet_path")

        if [ ! -e "$snippet_path" ]; then
            echo "[i] Creating \"$snippet_path\""

            mkdir -p "$snippet_path"
        fi
    fi

    snippet_path="$snippet_path/$filename"

    touch "$snippet_path"


    action=$(gum choose "inline" "open $EDITOR")

    case "$action" in
        "inline")
           snippet=$(gum write --placeholder "Snippet content")

           echo "$snippet" > "$snippet_path"
           ;;
        "open $EDITOR")
           edit "$s_path"
           ;;
        *)
            edit "$s_path"
            ;;
    esac
}

encrypt() {
    [ -z "$1" ] && abort "Missing snippet path"

    snippet_path="$SNIPPETS_DIR/$1"
    filename=""

    isValid="$(echo "$snippet_path" | grep /)"

    if [ -n "$isValid" ]; then
        filename=$(basename "$snippet_path")
        snippet_path=$(dirname "$snippet_path")

        if [ ! -e "$snippet_path" ]; then
            abort "$snippet_path doesn't exists... aborting..."
        fi
    fi

    snipper_dir="$snippet_path"
    snippet_path="$snippet_path/$filename"
    gpgId="$(cat $SNIP_GPG_ID_FILEPATH | tr -d '\n' | tr -d ' ')"

    cd "$snipper_dir"

    gpg --yes -e -r "$gpgId" $filename

    rm "$filename"
}

decrypt() {
    [ -z "$1" ] && abort "Missing snippet path"

    snippet_path="$SNIPPETS_DIR/$1"
    filename=""

    isValid="$(echo "$snippet_path" | grep /)"

    if [ -n "$isValid" ]; then
        filename=$(basename "$snippet_path")
        snippet_path=$(dirname "$snippet_path")

        if [ ! -e "$snippet_path" ]; then
            abort "$snippet_path doesn't exists... aborting..."
        fi
    fi


    if [ -e "$snippet_path/$filename" ]; then
        abort "$snippet_path/$filename is not encrypted... aborting..."
    fi

    snippet_path="$snippet_path/$filename.gpg"

    if [ ! -e "$snippet_path" ]; then
        abort "$snippet_path doesn't exists... aborting..."
    fi

    gpgId="$(cat $SNIP_GPG_ID_FILEPATH | tr -d '\n' | tr -d ' ')"

    gpg -q -d -u "$gpgId" "$snippet_path"
}

edit() {
    if [ -z "$1" ]; then
        snippet_path=$(find "$SNIPPETS_DIR" -type f | sed -e "s#$SNIPPETS_DIR/##g" | fzf --height=40% --preview "bat --color=always --style=numbers --line-range=:500 '$SNIPPETS_DIR/{}'")

        if [ -z "$snippet_path" ]; then
            exit
        fi

        snippet_path="$SNIPPETS_DIR/$snippet_path"
    else
        snippet_path="$SNIPPETS_DIR/$1"
    fi

    if [ -f "$snippet_path.gpg" ]; then
        gpgId="$(cat $SNIP_GPG_ID_FILEPATH | tr -d '\n' | tr -d ' ')"
        snippet=$(gpg -q -d -u "$gpgId" "$snippet_path.gpg")

        tmp=$(mktemp)
        echo "$snippet" > "$tmp"

        if [[ "$(uname -s)" == "Darwin" ]]; then
            last_mod=$(stat -f %m "$tmp")
        elif [[ "$(uname -s)" == "Linux" ]]; then
            last_mod=$(stat -c %Y "$tmp")
        fi

        $EDITOR "$tmp" &

        echo "Hit Ctrl-C to exit encrypted edit mode ..."

        while true; do
            if [[ "$(uname -s)" == "Darwin" ]]; then
                current_mod=$(stat -f %m "$tmp")
            elif [[ "$(uname -s)" == "Linux" ]]; then
                current_mod=$(stat -c %Y "$tmp")
            fi

            if [ "$current_mod" != "$last_mod" ]; then
                echo "File saved! Running action..."

                rm -f "$snippet_path.gpg"

                cat "$tmp" > "$snippet_path"
                encrypt "$1"

                last_mod=$current_mod
            fi
            sleep 1
        done

        exit
    fi

    if [ ! -f "$snippet_path" ]; then
        abort "\"$snippet_path\" doesn't exists or is a directory. Exiting ..."
    fi

    $EDITOR "$snippet_path"
}

del() {
    if [ -z "$1" ]; then
        snippet_path=$(find "$SNIPPETS_DIR" -mindepth 1 | sed -e "s#$SNIPPETS_DIR/##g" | fzf --height=40% --preview "bat --color=always --style=numbers --line-range=:500 '$SNIPPETS_DIR/{}'")

        if [ -z "$snippet_path" ]; then
            exit
        fi

        snippet_path="$SNIPPETS_DIR/$snippet_path"
    else
        snippet_path="$SNIPPETS_DIR/$1"
    fi

    if [ ! -e "$snippet_path" ]; then
        abort "\"$snippet_path\" doesn't exists. Exiting ..."
    fi

    if [ -d "$snippet_path" ]; then
        echo "⚠️ \"$snippet_path\" is a directory containing multiple snippets..."

        if gum confirm "Confirm deletion ?" --default="no"; then
            rm -rdf "$snippet_path"
        else
            echo "Abort"
        fi

        exit
    fi

    rm "$snippet_path"

    echo "✅ Deleted \"$snippet_path\""
}

list() {
    IS_RAW="false"
    snippet_path="$SNIPPETS_DIR/$1"

    shift

    if [[ "$1" == "--raw" ]]; then
        IS_RAW="true"
    fi

    if [ ! -d "$snippet_path" ]; then
        abort "\"$snippet_path\" doesn't exists or it is a file. Exiting ..."
    fi

    if [[ "$IS_RAW" == "false" ]]; then
        tree "$snippet_path"
    fi

    while IFS= read -r -d '' file; do
        snippet="${file#"$SNIPPETS_DIR"}"
        snippet="${snippet#/}"

        case "$snippet" in
            *.gpg)
                echo "[ENC] $snippet" | sed -e 's#.gpg$##g';;
            *)
                echo "[---] $snippet";;
        esac

    done < <(find "$snippet_path" -type f -print0)
    exit
}

search() {
    local snippet_path="$SNIPPETS_DIR"

    local query="${1:-}"

    if [ ! -d "$snippet_path" ]; then
        abort "\"$snippet_path\" doesn't exists. Exiting ..."
    fi

    local action="${2:-}"

    local -a allowedActions=()
    local actions="${3:-show,copy-to-clipboard,run,edit,delete}"

    IFS=',' read -ra allowedActions <<< "$actions"

    snippet_path=$(find "$snippet_path" -type f | sed -e "s#$SNIPPETS_DIR/##g" | fzf -q "$query" --height=40% --preview "bat --color=always --style=numbers --line-range=:500 '$SNIPPETS_DIR/{}'")

    if [ -z "$snippet_path" ]; then
        abort "$snippet_path doesn't exists"
        exit
    fi

    if [ -z "$action" ]; then
        action=$(gum choose "${allowedActions[@]}")
    fi

    if  [ "$action" == "edit" ]; then
        snippet_path=$(echo "$snippet_path" | sed 's#\.gpg$##')
        edit "$snippet_path"
    elif [ "$action" == "run" ]; then
        run "$snippet_path"
    elif [ "$action" == "show" ]; then
        show "$snippet_path"
    elif [ "$action" == "copy-to-clipboard" ]; then
        show "$snippet_path" | pbcopy
    elif [ "$action" == "delete" ]; then
        del "$snippet_path"
    fi
}

show() {
    # [ -z "$1" ] && abort "Missing snippet path"

    snippet_path="$SNIPPETS_DIR/$1"

    if [ -e "$snippet_path.gpg" ]; then
        snippet_path="$snippet_path.gpg"
    fi

    if [ -d "$snippet_path" ]; then
        snippet_path="$SNIPPETS_DIR/$(find "$snippet_path" -type f | sed -e "s#$SNIPPETS_DIR/##g" | fzf --height=40% --preview "bat --color=always --style=numbers --line-range=:500 "$SNIPPETS_DIR/{}"")"

        # echo "Snippet Path: $snippet_path"
        # exit

        if [ -z "$snippet_path" ]; then
            exit
        fi

        # echo "Snippet Path: $snippet_path"

        # if [ -f "$snippet_path.gpg" ]; then
        #     echo "HERE"
        #     snippet_path="$snippet_path.gpg"
        # fi
    fi

    if [ ! -f "$snippet_path" ]; then
        abort "\"$snippet_path\" doesn't exists or is a directory. Exiting ..."
    fi

    snippet=""

    if [[ "$snippet_path" == *.gpg ]]; then
        gpgId="$(cat $SNIP_GPG_ID_FILEPATH | tr -d '\n' | tr -d ' ')"
        snippet=$(gpg -q -d -u "$gpgId" "$snippet_path") || abort "Decryption Failed"
    else
        snippet=$(cat "$snippet_path")
    fi

    if [ -n "$2" ]; then
        if [[ "$2" == "--raw" ]]; then
            echo "$snippet"

            exit
        fi

        if [[ "$2" == "--copy" ]]; then
            echo "$snippet" | tr -d $'\n' | pbcopy

            exit
        fi
    fi

    ### vars are like this @{varName}
    ### If snip finds a @{varName}, it asks user for value for varName
    ### and substitutes all the @{varName} with the user inputted value
    #

    vars=()
    regex="@\{([^}]+)\}"

    # First pass: collect all unique variables
    while IFS= read -r line; do
        while [[ $line =~ $regex ]]; do
            varName="${BASH_REMATCH[1]}"

            # Check if we've already seen this variable
            found=false
            for item in "${vars[@]}"; do
                if [[ "$item" == "$varName" ]]; then
                    found=true
                    break
                fi
            done

            if [[ "$found" == false ]]; then
                vars+=("$varName")
            fi

            line="${line#*"${BASH_REMATCH[0]}"}"
        done
    done <<< "$snippet"

    # Second pass: prompt for each unique variable
    for varName in "${vars[@]}"; do
        initialVarName="$varName"

        ### Process functions like @shell divided by | pipe operator
        IFS='|' read -ra parts <<< "$varName"

        varName="${parts[0]}"

        delimiter=" defaults to "
        if [[ "$varName" == *"$delimiter"* ]]; then
            part1="${varName%% defaults to *}"
            part2="${varName##* defaults to }"
        else
            part1="$varName"
            part2=""
        fi


        actualVarName="$part1"
        defaultValue="$part2"

        if [ -n "$defaultValue" ]; then
            userInput=$(gum input --placeholder "Value for $actualVarName" --value="$defaultValue")
        else
            userInput=$(gum input --placeholder "Value for $actualVarName")
        fi

        ### Process functions like @shell divided by | pipe operator
        for part in "${parts[@]:1}"; do
            case "$part" in
                @shell*)
                    if [[ "$part" =~ \`([^\`]+)\` ]]; then
                        extracted="${BASH_REMATCH[1]}"

                        # echo "Starts with @shell: $extracted"

                        userInput=$(echo "$userInput" | $extracted)
                    fi
                    ;;
            esac
        done

        # Replace all occurrences of this variable
        snippet="${snippet//@\{$initialVarName\}/$userInput}"
    done

    echo "$snippet"
}

raw() {
    show "$1" "--raw"
}

run() {
    [ -z "$1" ] && abort "Missing snippet path"

    snippet_path="$SNIPPETS_DIR/$1"

    cmd=$(show "$@")

    echo "$cmd" | bat --color=always -p

    echo -e "\nPress CTRL-R to run, or any other key to exit...\n"

    key=""

    read -rsn1 key
    if [[ $key == $'\x12' ]]; then
        echo "Running: $cmd"

        eval "$cmd"

        exit
    fi
}

## Alias for show
get() {
    show "$1"
}

share() {
    [ -z "$1" ] && abort "Missing snippet path"

    snippet_path="$SNIPPETS_DIR/$1"

    if [ -e "$snippet_path.gpg" ]; then
        snippet_path="$snippet_path.gpg"
    fi

    if [ -d "$snippet_path" ]; then
        snippet_path=$(find "$snippet_path" -type f | fzf --delimiter / --with-nth -1 --height=40% --preview "bat --color=always --style=numbers --line-range=:500 {}")
    fi

    if [ ! -f "$snippet_path" ]; then
        abort "\"$snippet_path\" doesn't exists or is a directory. Exiting ..."
    fi

    snippet=""

    if [[ "$snippet_path" == *.gpg ]]; then

        if gum confirm "$1 is encrypted, are you sure to share it unencrypted ?" --default="no"; then
            snippet=$(decrypt "$1")
        else
            exit
        fi
    else
        snippet=$(cat "$snippet_path")
    fi

    echo "$snippet" | nc termbin.com 9999
}

sync() {
    if [ ! -e "$SNIP_DIR/.git" ]; then
        abort "\"$SNIP_DIR\" is not a git repository, you must init a git repository inside it before you can sync"
    fi

    commitMessage="$1"

    if [ -z "$commitMessage" ]; then
        commitMessage="Updated Snippets $(date "+%Y-%m-%d %H:%M:%S")"
    fi

    cd "$SNIP_DIR"

    git add .
    git commit -m "Updated Snippets"
    git push

    echo "[*] Done";
}

# Add bla=$(echo "" | rofi -dmenu -p "Enter Text > "); echo "${bla}"
runrofi() {
    if [ -z "$(which rofi)" ]; then
        echo "⚠️ rofi is not installed, install it before using this command"
        exit 1
    fi

    action="$1"

    if [ -z "$action" ]; then
        action="--copy"
    fi

    theme="$ROFI_USER_THEME"
    snippet_path=""

    if [ "$action" == "-a" ] || [ "$action" == "--add" ]; then
        if [ -z $theme ]; then
            snippet_path=$(find "$SNIPPETS_DIR" -type d | sed -e "s#$SNIPPETS_DIR/##g" | rofi -dmenu -p " snip $action")
        else
            snippet_path=$(find "$SNIPPETS_DIR" -type d | sed -e "s#$SNIPPETS_DIR/##g" | rofi -theme "$theme" -p " snip $action" -dmenu -i)
        fi

        if [ -z "$snippet_path" ]; then
            exit;
        fi

        if [ -d "$SNIPPETS_DIR/$snippet_path" ]; then
            snippet_name=$(rofi -dmenu -theme-str 'listview { enabled: false;}' -p ' Snippet Name >>')

            snippet_path="$snippet_path/$snippet_name"
        fi

        add "$snippet_path"

        exit
    fi

    if [ -z $theme ]; then
        snippet_path=$(find "$SNIPPETS_DIR" -type f | sed -e "s#$SNIPPETS_DIR/##g" | rofi -p " snip $action" -dmenu -i)
    else
        snippet_path=$(find "$SNIPPETS_DIR" -type f | sed -e "s#$SNIPPETS_DIR/##g" | rofi -theme "$theme" -p " snip $action" -dmenu -i)
    fi

    if [ -z "$snippet_path" ]; then
        exit;
    fi

    snippet_path="$SNIPPETS_DIR/$snippet_path"

    if [ "$action" == "-e" ] || [ "$action" == "--edit" ]; then
        "$EDITOR" "$snippet_path"
    elif [ "$action" == "-c" ] || [ "$action" == "--copy" ]; then
        cat "$snippet_path" | pbcopy

        notify-send "SNIP SNIPPETS MANAGER" "Copied $(basename "$snippet_path") To Clipboard"
    fi
}

config() {
    var="$1"

    if [ -z "$1" ]; then
        echo -e "Usage:\n"

        echo "$(basename "$0") config home -> print snip home path"
        echo "$(basename "$0") config snippets -> print snippets path"
        echo "$(basename "$0") config dotenv -> print config file (.env)"
        echo "$(basename "$0") config edit -> edit config file (.env)"
        echo "$(basename "$0") config editor -> print current EDITOR"
        exit
    fi

    if [ "$1" == "home" ]; then
        echo "$SNIP_DIR"
    elif [ "$1" == "snippets" ]; then
        echo "$SNIPPETS_DIR"
    elif [ "$1" == "dotenv" ]; then
        echo "$SNIP_CONFIG"
    elif [ "$1" == "editor" ]; then
        which "$EDITOR"
    elif [ "$1" == "edit" ]; then
        "$EDITOR" "$SNIP_CONFIG"
    fi
}

help() {
    local bold="" dim="" cyan="" green="" reset=""

    if [[ -t 1 && "${TERM:-dumb}" != "dumb" && -z "${NO_COLOR:-}" ]]; then
        bold=$'\033[1m'
        dim=$'\033[2m'
        cyan=$'\033[36m'
        green=$'\033[32m'
        reset=$'\033[0m'
    fi

    local name
    name=$(basename "$0")

    local cmd_width=10
    local alias_width=5
    local indent=2

    local offset=$((indent + cmd_width + alias_width))

    local cols
    cols=$(tput cols 2>/dev/null || echo 80)

    local desc_width=$((cols - offset))

    (( desc_width < 20 )) && desc_width=20

    printf '\n%s%s%s %s- Snippet Manager%s\n\n' \
        "$bold" "$name" "$reset" "$dim" "$reset"

    printf '%sUsage:%s\n' "$bold" "$reset"

    printf '  %s%s%s %s<command>%s %s[<args>]%s\n\n' \
        "$green" "$name" "$reset" \
        "$bold" "$reset" "$dim" "$reset"

    printf '%sCommands:%s\n' "$bold" "$reset"

    local i line first

    for ((i = 0; i < ${#cmds[@]}; i++)); do
        first=1

        while IFS= read -r line; do
            if (( first )); then
                printf '  %s%-*s%s%s%-*s%s%s\n' \
                    "$cyan" "$cmd_width" "${cmds[i]}" "$reset" \
                    "$green" "$alias_width" "${alss[i]}" "$reset" \
                    "$line"

                first=0
            else
                printf '%*s%s\n' "$offset" "" "$line"
            fi
        done < <(printf '%s\n' "${msgs[i]}" | fold -s -w "$desc_width")
    done

    printf '\n'
}

gpg_id() {
    if [ -z "$1" ]; then
        if [ ! -f "$SNIP_GPG_ID_FILEPATH" ]; then
            abort "Missing Param: GPG ID"
        else
            echo -e "$SNIP_DIR/.gpgid:\n" && cat "$SNIP_DIR/.gpgid"
        fi

        exit
    fi

    gpgId="$1"
    shift

    echo "$gpgId" > "$SNIP_DIR/.gpgid"
}

otp() {
    action="show"

    if [ "$1" == "edit" ]; then
        action="edit"
        shift
    elif [ "$1" == "del" ]; then
        action="del"
        shift
    elif [ "$1" == "show" ]; then
        shift
    fi

    OTP_DIR="$SNIPPETS_DIR/otp"
    s_path="$1"

    if [ ! -d "$OTP_DIR" ]; then
        mkdir -p "$OTP_DIR"
    fi

    if [ -z "$s_path" ]; then
        snippet_path=$(find "$OTP_DIR" -type f | sed -e "s#$OTP_DIR/##g" | fzf --height=40% --preview "bat --color=always --style=numbers --line-range=:500 '$OTP_DIR/{}'")

        if [ -z "$snippet_path" ]; then
            exit
        fi

        snippet_path="$OTP_DIR/$snippet_path"
        snippet_path=$(echo "$snippet_path" | sed 's#\.gpg$##')
    else
        snippet_path="$OTP_DIR/$s_path"
    fi

    if [ -f "$snippet_path.gpg" ]; then
        gpgId="$(cat $SNIP_GPG_ID_FILEPATH | tr -d '\n' | tr -d ' ')"
        otpSecret=$(gpg -q -d -u "$gpgId" "$snippet_path.gpg")

        if [ "$action" == "show" ]; then
            otp=$(oathtool --totp --base32 "$otpSecret")
            echo "$otp"
        elif [ "$action" == "edit" ]; then
            otpSecret=$(gum input --placeholder "Edit Encrypted OTP Secret" --value="$otpSecret")

            echo "$otpSecret" > "$snippet_path"

            snippet_path=$(echo "$snippet_path" | sed "s#^$SNIPPETS_DIR/##")

            encrypt "$snippet_path"
        elif [ "$action" == "del" ]; then
            rm -f "$snippet_path.gpg"

            echo "✅ Deleted $snippet_path.gpg"
        fi

        exit
    fi

    if [ ! -f "$snippet_path" ]; then
        otpSecret=$(gum input --placeholder "Enter New OTP Secret")

        if [ -z "$otpSecret" ]; then
            echo "⚠️ OTP Secret cannot be empty"
            exit
        fi

        mkdir -p "$(dirname "$snippet_path")"

        echo "$otpSecret" > "$snippet_path"

        if gum confirm "Do you want to encrypt the otp?" --default="no"; then
            encrypt "otp/$s_path"
        fi

        exit
    fi

    otpSecret=$(cat "$snippet_path")
    if [ "$action" == "show" ]; then
        otp=$(oathtool --totp --base32 "$otpSecret")
        echo "$otp"
    elif [ "$action" == "edit" ]; then
        otpSecret=$(gum input --placeholder "Edit OTP Secret" --value="$otpSecret")

        echo "$otpSecret" > "$snippet_path"
    elif [ "$action" == "del" ]; then
        rm -f "$snippet_path"

        echo "✅ Deleted $snippet_path"
    fi
}

password() {
    action="show"
    what=""

    if [ "$1" == "edit" ]; then
        action="edit"
        shift
    elif [ "$1" == "del" ]; then
        action="del"
        shift
    elif [ "$1" == "show" ]; then
        shift
    fi

    if [ "$action" == "show" ]; then
        if [ "$1" == "-p" ]; then
            what="password"
            shift
        elif [ "$1" == "-u" ]; then
            what="username"
            shift
        elif [ "$1" == "-l" ]; then
            what="url"
            shift
        elif [ "$1" == "-n" ]; then
            what="notes"
            shift
        fi
    fi

    PSW_DIR="$SNIPPETS_DIR/passwords"
    s_path="$1"

    if [ ! -d "$PSW_DIR" ]; then
        mkdir -p "$PSW_DIR"
    fi

    if [ -z "$s_path" ]; then
        snippet_path=$(find "$PSW_DIR" -type f | sed -e "s#$PSW_DIR/##g" | fzf --height=40% --preview "bat --color=always --style=numbers --line-range=:500 '$PSW_DIR/{}'")

        if [ -z "$snippet_path" ]; then
            exit
        fi

        snippet_path="$PSW_DIR/$snippet_path"
        snippet_path=$(echo "$snippet_path" | sed 's#\.gpg$##')
    else
        snippet_path="$PSW_DIR/$s_path"
    fi

    if [ -f "$snippet_path.gpg" ]; then
        gpgId="$(cat $SNIP_GPG_ID_FILEPATH | tr -d '\n' | tr -d ' ')"
        fileContent=$(gpg -q -d -u "$gpgId" "$snippet_path.gpg")

        if [ "$action" == "show" ]; then
            if [ -n "$what" ]; then
                echo "$fileContent" | grep -i "$what" | sed -e 's/^[^:]*://'
            else
                echo "$fileContent"
            fi
        elif [ "$action" == "edit" ]; then
            username=$(echo "$fileContent" | grep "username" | sed -e 's/^[^:]*://')
            password=$(echo "$fileContent" | grep "password" | sed -e 's/^[^:]*://')
            url=$(echo "$fileContent" | grep "url" | sed -e 's/^[^:]*://')
            notes=$(echo "$fileContent" | grep "notes" | sed -e 's/^[^:]*://')

            username=$(gum input --placeholder "Edit Username" --value="$username")
            password=$(gum input --placeholder "Edit Password" --value="$password")
            url=$(gum input --placeholder "Edit URL" --value="$url")
            notes=$(gum input --placeholder "Edit NOTES" --value="$notes")

            echo -e "username:$username\npassword:$password\nurl:$url\nnotes:$notes\n" > "$snippet_path"

            snippet_path=$(echo "$snippet_path" | sed "s#^$SNIPPETS_DIR/##")

            encrypt "$snippet_path"
        elif [ "$action" == "del" ]; then
            rm -f "$snippet_path.gpg"

            echo "✅ Deleted $snippet_path.gpg"
        fi

        exit
    fi

    if [ ! -f "$snippet_path" ]; then
        username=$(gum input --placeholder "Enter New Username")
        password=$(gum input --placeholder "Enter New Password")

        if [ -z "$password" ]; then
            echo "⚠️ Password cannot be empty"
            exit
        fi

        url=$(gum input --placeholder "Enter URL")

        notes=$(gum write --placeholder "Notes")

        mkdir -p "$(dirname "$snippet_path")"

        echo -e "username:$username\npassword:$password\nurl:$url\nnotes:$notes\n" > "$snippet_path"

        if gum confirm "Do you want to encrypt the password?" --default="no"; then
            encrypt "passwords/$s_path"
        fi

        exit
    fi

    fileContent=$(cat "$snippet_path")
    if [ "$action" == "show" ]; then
        if [ -n "$what" ]; then
            echo "$fileContent" | grep -i "$what" | sed -e 's/^[^:]*://'
        else
            echo "$fileContent"
        fi
    elif [ "$action" == "edit" ]; then
        username=$(cat "$snippet_path" | grep "username" | sed -e 's/^[^:]*://')
        password=$(cat "$snippet_path" | grep "password" | sed -e 's/^[^:]*://')
        url=$(cat "$snippet_path" | grep "url" | sed -e 's/^[^:]*://')
        notes=$(cat "$snippet_path" | grep "notes" | sed -e 's/^[^:]*://')

        username=$(gum input --placeholder "Edit Username" --value="$username")
        password=$(gum input --placeholder "Edit Password" --value="$password")
        url=$(gum input --placeholder "Edit URL" --value="$url")
        notes=$(gum input --placeholder "Edit NOTES" --value="$notes")

        echo -e "username:$username\npassword:$password\nurl:$url\nnotes:$notes\n" > "$snippet_path"
    elif [ "$action" == "del" ]; then
        rm -f "$snippet_path"

        echo "✅ Deleted $snippet_path"
    fi
}

__add_or_show() {
    local DIR="$1"

    local DIR_PATH="$SNIPPETS_DIR/$DIR"
    local s_path="$2"

    local actions="${3:-show,copy-to-clipboard,run,edit,delete}"

    local snippet_path="$DIR_PATH/$s_path"

    if [ -z "$s_path" ]; then
       search "$DIR" "" "$actions"

       exit
    fi

    if [ ! -f "$snippet_path" ] && [ ! -f "$snippet_path.gpg" ]; then
        add "$DIR/$s_path"
    else
        show "$DIR/$s_path"
    fi
}


api() {
    local DIR="api"

    __add_or_show "$DIR" "$1" "show,copy-to-clipboard,edit,delete"
}

prompt() {
    local DIR="prompts"

    __add_or_show "$DIR" "$1" "show,copy-to-clipboard,edit,delete"
}

put() {
      local s_path="$1"
      local target="$SNIPPETS_DIR/$s_path"

      [ -z "$s_path" ] && abort "Missing snippet path"
      case "/$s_path/" in */../*) abort "Invalid snippet path" ;; esac

      if [ -e "$target" ] || [ -e "$target.gpg" ]; then
          abort "Snippet already exists"
      fi

      umask 077
      mkdir -p "$(dirname "$target")" || abort "Cannot create folder"

      local tmp
      tmp=$(mktemp "$target.XXXXXX") || abort "Cannot create file"

      if [ "$2" == "--encrypt" ]; then
          local gpgId
          gpgId=$(tr -d ' \n' < "$SNIP_GPG_ID_FILEPATH")

          # Plaintext goes straight to gpg and never touches the disk
          if [ -z "$gpgId" ] || ! gpg --batch --yes -e -r "$gpgId" -o "$tmp"; then
              rm -f "$tmp"
              abort "Encryption failed"
          fi

          target="$target.gpg"
      else
          cat > "$tmp"
      fi

      mv "$tmp" "$target"
  }

is_path() {
    [[ "$1" == ?*/?* ]]
}

cmd="$1"

if [ -z "$1" ]; then

    cmd="help"

fi

if is_path "$1"; then
   search "$1"

   exit;
fi

cmd_found=false

# Take command and run script
for ((i=0; i<$COUNT; i++)); do
        if [ "$cmd" = "${cmds[i]}" -o "$cmd" = "${alss[i]}" ]; then

                cmd_found=true

                shift

                ${cmds[i]} "$@"
                break

        fi
done

if [ $cmd_found == false ]; then

    if [ -z "$1" ]; then

        help
        exit

    fi

fi
