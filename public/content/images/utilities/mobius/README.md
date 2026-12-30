# Möbius 주행 화면

[Möbius 965b2a3](https://github.com/YooJuno/perception_studio/tree/965b2a3b94a31f76e0ddf82285c048f2b363e53a)에서 실제 주행 영상과 점군에 검출 결과를 표시한 화면입니다. 여섯 장 모두 Ubuntu에서 1450×850으로 캡처했습니다.

## 입력과 처리

- [Argoverse 2 Sensor Dataset](https://www.argoverse.org/av2.html), Argo AI. Benjamin Wilson 외, *Argoverse 2: Next Generation Datasets for Self-driving Perception and Forecasting*, NeurIPS Datasets and Benchmarks 2021.
- 주행 `04994d08-156c-3018-9717-ba0e29be8153`의 145번째 프레임. 스캔 시각은 `315971500460100000` ns입니다.
- 카메라 YOLOX-s와 Standard 융합을 유지하고 LiDAR 검출기만 CenterPoint tiny(A)에서 TransFusion(B)으로 변경했습니다. 두 번 모두 단일 프레임에서 추적 이력과 모델 출력 캐시 없이 실행했습니다.
- `scene.png`와 `models.png`는 A, `overlay.png`와 `differences.png`는 A와 B의 비교입니다. `pedestrian-4.png`와 `pedestrian-26.png`는 A의 후보를 각각 선택해 왼쪽 전방 영상을 같은 배율로 확대한 것입니다.

## 보행자 평가

모델 출력을 만든 뒤 [오류 집계 코드](https://github.com/YooJuno/perception_studio/blob/965b2a3b94a31f76e0ddf82285c048f2b363e53a/tools/driving_detection_failures.py)로 각 결과를 공식 주석과 대조했습니다. 자차 반경 30m, 동일 클래스, 수평 중심 거리 2m 이내의 일대일 대응을 적용했습니다. 화면 상단의 모델 간 비교에는 반경 필터를 적용하지 않았습니다.

| LiDAR 검출기 | 보행자 검출 | 주석과 대응 | 오검출 | 미검출 |
| --- | ---: | ---: | ---: | ---: |
| CenterPoint tiny | 14 | 8 | 6 | 3 |
| TransFusion | 3 | 3 | 0 | 8 |

4번과 26번에 가장 가까운 주석은 모두 `f9cfaaef-06e8-45c0-8904-8f6dc76a7d41`입니다. 수평 중심 거리는 각각 0.436m, 1.232m입니다.

## 출처와 이용 조건

원본 데이터에는 [Argoverse 이용 조건](https://www.argoverse.org/about.html)이 적용됩니다. 영상·점군에 추론 결과와 앱 인터페이스를 더한 이 폴더의 여섯 캡처도 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)으로 공유합니다.
