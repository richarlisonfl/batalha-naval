from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

BOARD_SIZE = 10
FLEET = {
    "carrier": ("Porta-aviões", 5),
    "battleship": ("Encouraçado", 4),
    "cruiser": ("Cruzador", 3),
    "submarine": ("Submarino", 3),
    "destroyer": ("Destroyer", 2),
}

Coordinate = tuple[int, int]


def parse_coordinate(value: Any) -> Coordinate | None:
    if not isinstance(value, dict):
        return None
    row, col = value.get("row"), value.get("col")
    if type(row) is not int or type(col) is not int:
        return None
    if not (0 <= row < BOARD_SIZE and 0 <= col < BOARD_SIZE):
        return None
    return row, col


def validate_fleet(ships: Any) -> tuple[dict[str, set[Coordinate]] | None, str | None]:
    if not isinstance(ships, list) or len(ships) != len(FLEET):
        return None, "A frota deve conter exatamente cinco navios."

    placed: dict[str, set[Coordinate]] = {}
    occupied: set[Coordinate] = set()

    for ship in ships:
        if not isinstance(ship, dict):
            return None, "Formato de navio inválido."
        ship_id = ship.get("id")
        if not isinstance(ship_id, str) or ship_id not in FLEET or ship_id in placed:
            return None, "Navio desconhecido ou repetido."

        raw_cells = ship.get("cells")
        if not isinstance(raw_cells, list):
            return None, "As coordenadas do navio são inválidas."
        cells: list[Coordinate] = []
        for raw_cell in raw_cells:
            coordinate = parse_coordinate(raw_cell)
            if coordinate is None:
                return None, "Há uma coordenada fora do tabuleiro."
            cells.append(coordinate)

        expected_size = FLEET[ship_id][1]
        if len(cells) != expected_size or len(set(cells)) != expected_size:
            return None, f"{FLEET[ship_id][0]} deve ocupar {expected_size} casas distintas."

        rows = {row for row, _ in cells}
        cols = {col for _, col in cells}
        if len(rows) != 1 and len(cols) != 1:
            return None, "Os navios devem ficar na horizontal ou vertical."
        ordered = sorted(cells)
        if len(rows) == 1:
            contiguous = [col for _, col in ordered]
        else:
            contiguous = [row for row, _ in ordered]
        if contiguous != list(range(contiguous[0], contiguous[0] + expected_size)):
            return None, "As casas de cada navio devem ser consecutivas."

        cell_set = set(cells)
        if occupied.intersection(cell_set):
            return None, "Os navios não podem se sobrepor."
        occupied.update(cell_set)
        placed[ship_id] = cell_set

    if set(placed) != set(FLEET):
        return None, "A frota está incompleta."
    return placed, None


@dataclass
class Player:
    name: str
    ws: Any
    ships: dict[str, set[Coordinate]] = field(default_factory=dict)
    shots: dict[Coordinate, bool] = field(default_factory=dict)
    connected: bool = True


@dataclass
class Room:
    code: str
    players: list[Player] = field(default_factory=list)
    status: str = "waiting"
    turn: int = 0
    winner: int | None = None
    end_reason: str | None = None
    history: list[dict[str, Any]] = field(default_factory=list)

    def all_ship_cells(self, player_index: int) -> set[Coordinate]:
        return set().union(*self.players[player_index].ships.values())

    def shoot(self, player_index: int, coordinate: Coordinate) -> tuple[bool | None, str | None]:
        if self.status != "playing":
            return None, "A partida ainda não está em andamento."
        row, col = coordinate
        if type(row) is not int or type(col) is not int or not (
            0 <= row < BOARD_SIZE and 0 <= col < BOARD_SIZE
        ):
            return None, "Coordenada inválida."
        if self.turn != player_index:
            return None, "Não é a sua vez."
        shooter = self.players[player_index]
        if coordinate in shooter.shots:
            return None, "Essa coordenada já foi atacada."

        target_cells = self.all_ship_cells(1 - player_index)
        hit = coordinate in target_cells
        shooter.shots[coordinate] = hit
        self.history.append({
            "player": player_index,
            "row": coordinate[0],
            "col": coordinate[1],
            "hit": hit,
        })
        if hit and set(shooter.shots).intersection(target_cells) == target_cells:
            self.status = "finished"
            self.winner = player_index
        else:
            self.turn = 1 - player_index
        return hit, None
