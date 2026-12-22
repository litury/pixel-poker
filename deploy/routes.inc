location = /duel { return 307 /league$is_args$args; }
location ~ ^(/(?:solo|profile|league|ranking|duel|review|daily|playground|room/[\w-]+))/$ {
    return 308 $1$is_args$args;
}
location ~ ^/(solo|league|daily)$ { try_files /$1.html =404; add_header Cache-Control "no-cache"; }
location ~ "^/room/[A-Z0-9]{5}$" { try_files /room.html =404; add_header Cache-Control "no-cache"; }
location ~ ^/(?:profile|ranking|review|playground|room/[\w-]+)$ {
    rewrite ^ /index.html last;
}
location = /index.html { add_header Cache-Control "no-cache"; }
location ~ ^/(pixel|voice)/ { add_header Cache-Control "no-cache"; }
location / { try_files $uri $uri/ =404; }
