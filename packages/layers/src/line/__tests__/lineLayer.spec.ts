import LineLayer from '../index';

describe('lineLayer', () => {
  it('lineLayer test', () => {
    const layer = new LineLayer();

    expect(layer.type).toEqual('LineLayer');
  });

  it('uses east-to-west as the default pattern orientation', () => {
    const layer = new LineLayer();

    expect(layer.getLinePatternOrientation()).toEqual('east-to-west');
  });

  it('updates the pattern orientation and re-renders', () => {
    const layer = new LineLayer();
    const reRender = jest.fn();
    (layer as any).reRender = reRender;

    layer.setLinePatternOrientation('west-to-east');

    expect(layer.getLinePatternOrientation()).toEqual('west-to-east');
    expect(reRender).toHaveBeenCalledTimes(1);
  });

  it('rejects unsupported pattern orientations', () => {
    const layer = new LineLayer();

    expect(() => layer.setLinePatternOrientation('north-to-south' as any)).toThrow(
      "linePatternOrientation must be 'west-to-east' or 'east-to-west'",
    );
  });
});
