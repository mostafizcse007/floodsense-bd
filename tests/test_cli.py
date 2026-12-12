from floodsense.cli import main


def test_predict_cli(capsys):
    code = main(
        [
            "predict", "--district", "sunamganj",
            "--rain-24h", "70", "--rain-72h", "180", "--rain-7d", "320", "--forecast-48h", "120",
            "--river-ratio", "1.1",
        ]
    )
    assert code == 0
    assert "Flood probability" in capsys.readouterr().out


def test_districts_command(capsys):
    assert main(["districts"]) == 0
    out = capsys.readouterr().out
    assert "sunamganj" in out
    assert "feni" in out
