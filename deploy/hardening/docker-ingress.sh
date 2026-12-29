#!/bin/sh
# Docker-published ports bypass UFW INPUT rules. Restrict NEW internet traffic
# in Docker's forwarding chain while leaving container/loopback traffic alone.
set -eu
wan_interface=${1:-$(ip -4 route show default | awk 'NR == 1 {print $5}')}
test -n "$wan_interface"
for firewall in iptables ip6tables; do
  if ! "$firewall" -w -nL DOCKER-USER >/dev/null 2>&1; then
    # Docker IPv6 forwarding may be disabled entirely.
    continue
  fi
  "$firewall" -w -N BEXTUDIO-INGRESS 2>/dev/null || true
  "$firewall" -w -F BEXTUDIO-INGRESS
  "$firewall" -w -A BEXTUDIO-INGRESS -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
  "$firewall" -w -A BEXTUDIO-INGRESS -p tcp -m conntrack --ctorigdstport 80 -j RETURN
  "$firewall" -w -A BEXTUDIO-INGRESS -p tcp -m conntrack --ctorigdstport 443 -j RETURN
  "$firewall" -w -A BEXTUDIO-INGRESS -j DROP
  "$firewall" -w -C DOCKER-USER -i "$wan_interface" -j BEXTUDIO-INGRESS 2>/dev/null ||
    "$firewall" -w -I DOCKER-USER 1 -i "$wan_interface" -j BEXTUDIO-INGRESS
done
