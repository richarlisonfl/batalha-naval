import unittest

from servidor.game import Room, Player, validate_fleet


def valid_fleet():
    return [
        {"id": "carrier", "cells": [{"row": 0, "col": col} for col in range(5)]},
        {"id": "battleship", "cells": [{"row": 1, "col": col} for col in range(4)]},
        {"id": "cruiser", "cells": [{"row": 2, "col": col} for col in range(3)]},
        {"id": "submarine", "cells": [{"row": 3, "col": col} for col in range(3)]},
        {"id": "destroyer", "cells": [{"row": 4, "col": col} for col in range(2)]},
    ]


class FleetValidationTests(unittest.TestCase):
    def test_accepts_complete_fleet(self):
        ships, error = validate_fleet(valid_fleet())
        self.assertIsNone(error)
        self.assertEqual(len(ships), 5)

    def test_rejects_overlap(self):
        ships = valid_fleet()
        ships[1]["cells"] = [{"row": 0, "col": col} for col in range(4)]
        _, error = validate_fleet(ships)
        self.assertEqual(error, "Os navios não podem se sobrepor.")

    def test_rejects_non_contiguous_ship(self):
        ships = valid_fleet()
        ships[0]["cells"][-1] = {"row": 0, "col": 6}
        _, error = validate_fleet(ships)
        self.assertEqual(error, "As casas de cada navio devem ser consecutivas.")


class ShootingTests(unittest.TestCase):
    def make_room(self):
        room = Room("TEST")
        room.players = [Player("Um", None), Player("Dois", None)]
        fleet, _ = validate_fleet(valid_fleet())
        room.players[0].ships = fleet
        room.players[1].ships = fleet
        room.status = "playing"
        return room

    def test_turn_changes_and_hit_is_recorded(self):
        room = self.make_room()
        hit, error = room.shoot(0, (0, 0))
        self.assertTrue(hit)
        self.assertIsNone(error)
        self.assertEqual(room.turn, 1)

    def test_rejects_repeated_shot(self):
        room = self.make_room()
        room.shoot(0, (9, 9))
        room.shoot(1, (8, 9))
        _, error = room.shoot(0, (9, 9))
        self.assertEqual(error, "Essa coordenada já foi atacada.")

    def test_rejects_out_of_bounds_shot(self):
        room = self.make_room()
        _, error = room.shoot(0, (10, 0))
        self.assertEqual(error, "Coordenada inválida.")

    def test_wins_after_all_ship_cells_are_hit(self):
        room = self.make_room()
        target_cells = sorted(room.all_ship_cells(1))
        safe_misses = [(row, col) for row in (8, 9) for col in range(10)]
        for coordinate in target_cells:
            if room.turn == 1:
                room.shoot(1, safe_misses.pop())
            hit, error = room.shoot(0, coordinate)
            self.assertTrue(hit)
            self.assertIsNone(error)
        self.assertEqual(room.status, "finished")
        self.assertEqual(room.winner, 0)


if __name__ == "__main__":
    unittest.main()
